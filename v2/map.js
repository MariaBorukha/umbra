const $=id=>document.getElementById(id);
const {world,events,labels,cities,visas}=geo;
const map=$('map'),front=$('globe'),back=$('base'),ctx=front.getContext('2d'),g=back.getContext('2d');
const countryList=topojson.feature(world,world.objects.countries).features;
const mesh=nationalBorders(world,labels);

const labelOrder=labels.map((v,i)=>i).sort((a,b)=>labels[b][4]-labels[a][4]);
const byCode=Object.fromEntries(labels.map((v,i)=>[v[0],i]));

const clip=d3.geoOrthographic().clipAngle(89.9995).precision(.4);
const grid=d3.geoGraticule().step([15,15])();
const line=p=>({type:'LineString',coordinates:p}),poly=p=>({type:'Polygon',coordinates:[p]});
const path=d3.geoPath(clip,g);
const DEG=Math.PI/180,clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),wrap=n=>((n+540)%360+360)%360-180;
let W,H,cx,cy,r0,R,dpr,lon=18,lat=21,zoom=1,selected=1,eventInfo=events[1],home,spot,picked=null,texture,redrawPending=0,stopped=0,animation=0;
const mobile=()=>window.innerWidth<=900;
/*LOOKUP*/
function countryInfo(i){return labels[i]||['','Открытая вода']}
const isVisible=(x,y)=>Math.sin(lat*DEG)*Math.sin(y*DEG)+Math.cos(lat*DEG)*Math.cos(y*DEG)*Math.cos((lon-x)*DEG);
function xy(x,y){return clip([x,y])}
function starfield(){
 let c=$('stars'),t=c.getContext('2d'),w=innerWidth,h=$('stage').offsetHeight+$('stage').offsetTop;
 c.width=w*dpr;c.height=h*dpr;c.style.width=w+'px';c.style.height=h+'px';t.scale(dpr,dpr);
 let s=185620;const rnd=()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);
 for(let i=0;i<w*h/580;i++){
   let x=rnd()*w,y=rnd()*h,r=.24+rnd()**5*.93;
   t.fillStyle='rgba(194,216,254,'+(.08+rnd()**1.7*.48)+')';
   if(r>1.1){t.shadowBlur=6;t.shadowColor='#9cc6ff'}
   t.beginPath();t.arc(x,y,r,0,Math.PI*2);t.fill();t.shadowBlur=0
 }
}
// The screen geometry stays in CSS pixels. In motion, avoid filling four
// times as many pixels on Retina displays. Restore native sharpness on stop.
function resolution(scale){
 const w=Math.round(W*scale),h=Math.round(H*scale);
 for(const c of [front,back]){
   if(c.width!==w||c.height!==h){c.width=w;c.height=h}
   c.getContext('2d').setTransform(scale,0,0,scale,0,0)
 }
}
function resize(){
 W=map.offsetWidth;H=map.offsetHeight;dpr=Math.min(devicePixelRatio||1,2);

 cx=W/2;
 cy=(H-(mobile()?23:28))/2;
 r0=mobile()?Math.min(W*.48,H*.457):Math.min((W-94)*.5,(H-73)*.5);
 starfield();paint(false);sizeRail()
}
// Orthographic projection on a single continuous raster. Use vector coastlines
// as the land mask at every zoom, including islands and antimeridian crossings.
const coarse=geo.coarse;
const briefLand=topojson.feature(coarse,coarse.objects.land);
const briefBorders=nationalBorders(coarse,labels);
const land=topojson.feature(world,world.objects.land);
/*BORDERS*/
const hydro=geo.water;
const rivers=topojson.feature(hydro,hydro.objects.rivers).features;
const lakes=topojson.feature(hydro,hydro.objects.lakes).features;
const waterByZoom=[1.6,3,4,5,6.3,9].map(level=>({
 rivers:{type:'FeatureCollection',features:rivers.filter(f=>f.properties.zoom<=level&&f.properties.rank<=level+2)},
 lakes:{type:'FeatureCollection',features:lakes.filter(f=>f.properties.zoom<=level+.8)}
}));
const cache=document.createElement('canvas'),tex=cache.getContext('2d');
const layer=document.createElement('canvas'),layerG=layer.getContext('2d',{willReadFrequently:true});
function setupTerrain(src){
 const image=new Image();
 image.onload=()=>{
   const w=image.naturalWidth,h=image.naturalHeight,shade=new Uint8Array(w*h);
   layer.width=w;layer.height=128;
   for(let y=0;y<h;y+=128){
     layerG.drawImage(image,0,-y);
     const data=layerG.getImageData(0,0,w,128).data;
     for(let k=0;k<data.length;k+=4)shade[y*w+(k>>2)]=data[k]
   }
   layer.width=1;layer.height=1;
   texture={w,h,shade};image.src='';fastGlobe.warm();
   if(!detailGlobe.warm()&&!animation&&!pointers.size)paint(false)
 };image.src=src
}
function planet(fast,landObj){
 const rad=R,diam=2*rad;
 let sea=g.createRadialGradient(cx-R*.24,cy-R*.48,0,cx,cy,R);
 sea.addColorStop(0,'#1c4066');sea.addColorStop(.7,'#0e2843');sea.addColorStop(1,'#050f1e');
 g.fillStyle=sea;g.fillRect(0,0,W,H);
 g.save();g.beginPath();path(landObj);g.clip();
 if(!texture){g.fillStyle='#455f79';g.fillRect(0,0,W,H);g.restore();return}
 const {w,h,shade}=texture;
 const scale=Math.min(fast?.8:dpr,fast?440/Math.min(H,diam):1450/Math.min(H,diam));
 const x0=Math.max(0,cx-rad),y0=Math.max(0,cy-rad),width=Math.ceil(Math.min(W,cx+rad)-x0),height=Math.ceil(Math.min(H,cy+rad)-y0);
 const tw=Math.ceil(width*scale),th=Math.ceil(height*scale);
 if(cache.width!==tw||cache.height!==th){cache.width=tw;cache.height=th}
 const frame=tex.createImageData(tw,th),pixels=frame.data,sl=Math.sin(lat*DEG),cl=Math.cos(lat*DEG);
 const f1=w/360,f2=h/Math.PI,f3=w/(2*Math.PI),a=(lon+180)*f1;
 for(let j=0;j<th;j++){
   const Y=(cy-y0-(j+.5)/scale)/rad,lim=Math.sqrt(Math.max(0,1-Y*Y));
   const mi=Math.max(0,Math.floor((cx-x0-rad*lim)*scale)-1),ma=Math.min(tw,Math.ceil((cx-x0+rad*lim)*scale)+1);
   for(let i=mi;i<ma;i++){
      const X=(x0+(i+.5)/scale-cx)/rad,Z=Math.sqrt(Math.max(0,1-Y*Y-X*X));
      let u=(a+Math.atan2(X,Z*cl-Y*sl)*f3+w-.5)%w, v=clamp(h*.5-Math.asin(clamp(Y*cl+Z*sl,-1,1))*f2-.5,0,h-1.001);
      const ix=u|0,iy=v|0,fx=u-ix,fy=v-iy,p=iy*w+ix,next=ix+1===w?p-w+1:p+1;
      const gray=(shade[p]*(1-fx)+shade[next]*fx)*(1-fy)+(shade[p+w]*(1-fx)+shade[next+w]*fx)*fy;
      const sun=clamp(.19+Z*.85+.33*Y-.18*X,.15,1.22),edge=(1-Z)**4;
      const d=(gray-206)*(fast?.57:.77),k=(j*tw+i)*4;
      pixels[k]=(66+d*.75)*sun+edge*49;pixels[k+1]=(96+d*.82)*sun+edge*109;pixels[k+2]=(114+d*.92)*sun+edge*164;pixels[k+3]=255
   }
 }
 tex.putImageData(frame,0,0);g.drawImage(cache,x0,y0,tw/scale,th/scale);g.restore()
}
/*FAST*/
/*DETAIL*/
/*CLOUD*/
let heatEnabled=false,comparing=false,other=null;
let revision=0,settledFrame=0;
function paint(fast=false){
 if(!W)return;
 const id=++revision;
 resolution(fast?1:dpr);
 detailGlobe.cancel();
 R=r0*zoom;
 map.classList.toggle('expanded',zoom>1.065);
 clip.translate([cx,cy]).scale(R).rotate([-lon,-lat,0]).precision(fast?.8:.22);

 terrainFrame(null,fast,false);
 layoutMarkers(fast);overlay(fast);
 $('minus').disabled=zoom<=.72;$('plus').disabled=zoom>=28;
 if(fast)return;
 const render=bitmap=>{
   if(id!==revision){bitmap?.close();return}
   try{
     terrainFrame(bitmap,false,!bitmap);
     settledFrame=id
   }finally{bitmap?.close()}
 };
 if(!detailGlobe.render({W,H,R,cx,cy,zoom,lon,lat,dpr},render)&&texture)render(null)
}
function terrainFrame(bitmap,fast,legacy){
 g.clearRect(0,0,W,H);g.save();
 g.beginPath();g.arc(cx,cy,R,0,Math.PI*2);
 if(!fast&&R<=Math.hypot(W,H)*.65){
   g.fillStyle='#142a42';g.shadowColor='#417fc0';g.shadowBlur=27*dpr;g.fill();g.shadowBlur=0
 }
 g.clip();g.lineJoin='round';g.lineCap='round';
 const stroke=(obj,color,width)=>{g.beginPath();path(obj);g.strokeStyle=color;g.lineWidth=width;g.stroke()};
 const fill=(obj,color)=>{g.beginPath();path(obj);g.fillStyle=color;g.fill()};
 if(bitmap)g.drawImage(bitmap,0,0,W,H);
 else if(legacy||!fastGlobe.draw(g)){
   const detailed=legacy&&zoom>1.42,shape=detailed?land:briefLand;
   if(legacy)planet(false,shape);
   else{
     g.fillStyle='#143555';g.fillRect(0,0,W,H);
     fill(shape,'#47677f')
   }
   if(legacy){
     const water=waterByZoom[zoom<1.6?0:zoom<3?1:zoom<5?2:zoom<9?3:zoom<15?4:5];
     stroke(water.rivers,zoom<2?'#8cc6da58':'#78b9d1ab',zoom<2?.65:1);
     fill(water.lakes,'#183b59');stroke(water.lakes,'#92c4d99e',.6)
   }
   stroke(shape,'#a5cbeb88',.78);
   stroke(detailed?mesh:briefBorders,'#cfdeec94',.87)
 }
 const e=eventInfo;
 if(heatEnabled)paintCloud(g,+e.date.slice(5,7),fast);
 drawBoundaries(stroke);
 if(e.partial.length){
   fill(poly(e.partial),'rgba(159,153,220,.135)');
   g.setLineDash([4,4]);stroke(line(e.partial),'#cbc4ffb0',1.05);g.setLineDash([])
 }
 if(!fast)stroke(grid,'#b4d4fd1b',.65);
 if(e.band.length){
   fill(poly(e.band),zoom<3?'#ffb443a0':zoom<7?'#ffc06155':'#f8bb5c34');
   stroke(line(e.band),'#ffcf76da',1.1);
   if(e.line.length){
    if(!fast){g.shadowBlur=10*dpr;g.shadowColor='#ffad45'}
    stroke(line(e.line),'#ffb741b0',3);g.shadowBlur=0;
    stroke(line(e.line),'#fff4bd',1.45)
   }
 }
 if(R*.58<Math.hypot(W,H)*.54){
   let vignette=g.createRadialGradient(cx,cy,R*.58,cx,cy,R);
   vignette.addColorStop(0,'#00000000');vignette.addColorStop(.85,'#020a1c24');vignette.addColorStop(.978,'#4c99dc3d');vignette.addColorStop(1,'#a8defaaf');
   g.fillStyle=vignette;g.fillRect(0,0,W,H)
 }
 g.restore();
 g.beginPath();g.arc(cx,cy,R,0,2*Math.PI);g.lineWidth=1.2;g.strokeStyle='#a8d7ff94';g.stroke()
}
function refine(){
 clearTimeout(stopped);stopped=setTimeout(()=>{if(!pointers.size&&!animation)paint(false)},145)
}
function requestPaint(){
 if(!redrawPending)redrawPending=requestAnimationFrame(()=>{redrawPending=0;paint(true)});
 refine()
}
let motionIds=[],markerIds=[],visibleCities=[],extrema=[],labelPositions=[],coreIds;
const byPopulation=Array.from(cities.keys()).filter(j=>cities[j][4]>0&&cities[j][5]!=='Sobral Base').sort((a,b)=>cities[b][4]-cities[a][4]);
const jet=new Path2D('M0 -7 C1 -7 1.4 -6 1.4 -2 L6 1 L6 2.4 L1.3 1 L1 4.5 L3 6 L3 7 L0 6 L-3 7 L-3 6 L-1 4.5 L-1.3 1 L-6 2.4 L-6 1 L-1.4 -2 C-1.4 -6 -1 -7 0 -7Z');
function prepareMarkers(e){
 coreIds=new Set(e.core);
 markerIds=Array.from(new Set([...e.places,...e.core,...e.near,...byPopulation]));
 motionIds=markerIds.slice(0,Math.max(1200,e.core.length+160))
}
function layoutMarkers(fast=false){
 const e=eventInfo,occupied=[],compact=mobile()&&zoom<1.4;
 visibleCities=[];extrema=[];labelPositions=[];
 const mid=mobile()?0:38,right=W-mid;
 function room(x,y,w,h){
    if(x-w/2<mid||x+w/2>right||y<7||y>H-12||Math.hypot(Math.abs(x-cx)+w*.5,Math.abs(y-cy)+h*.4)>R+1)return false;
    return !occupied.some(a=>Math.abs(a[0]-x)<(a[2]+w)/2+4&&Math.abs(a[1]-y)<(a[3]+h)/2+3)
 }
 const reserve=(x,y,w,h)=>occupied.push([x,y,w,h]);
 const peak=(p,feature,name)=>{
   if(!p||isVisible(...p)<0)return;
   let [x,y]=xy(...p);
   if(x<mid||x>right||y<0||y>H)return;
   if(extrema.some(a=>Math.hypot(a.x-x,a.y-y)<17))return;
   extrema.push({x,y,feature,name,p});reserve(x,y,13,13);
 };
 if((picked||spot)?.feature==='duration'&&e.longest)peak(e.longest.point,'duration','Максимум длительности');
 peak(e.peak,'peak','Максимум затмения');
 if(e.longest&&(picked||spot)?.feature!=='duration')peak(e.longest.point,'duration','Максимум длительности');
 if(home?.name&&isVisible(home.x,home.y)>0){const [tx,ty]=xy(home.x,home.y);reserve(tx,ty-30,Math.min(190,home.name.length*7+18),22)}
 const cap=compact?5:zoom<1.6?9:zoom<3?16:zoom<6?27:zoom<12?45:75;
 const minPop=zoom<1.45?1000000:zoom<2.6?450000:zoom<4?180000:zoom<7?70000:zoom<12?20000:zoom<18?9000:0;
 const rare=e.core.length===0;
 ctx.save();ctx.letterSpacing='0px';
 const named=new Set();
 for(const j of fast?motionIds:markerIds){
    if(visibleCities.length>=cap)break;
    const c=cities[j],route=coreIds.has(j),sample=e.places.includes(j),main=sample||route;
    if(!main&&zoom<1.45&&!rare)break;
    if(!main&&zoom<1.45&&!e.near.includes(j))break;
    if(!sample&&c[4]<(route?minPop*.25:minPop))continue;
    if(!c[1]||isVisible(c[2],c[3])<.15)continue;
    let [x,y]=xy(c[2],c[3]);
    if(x<mid||x>right||y<7||y>H-7)continue;
    const size=compact?10:main?12:11,plane=!!c[6]&&(main||zoom>=3||rare);
    const marker=plane?15:9;
    if(!room(x,y,marker,marker)||named.has(c[0]))continue;
    named.add(c[0]);reserve(x,y,marker,marker);
    ctx.font=(main?'550 ':'450 ')+size+'px Onest, sans-serif';
    const width=ctx.measureText(c[0]).width+5;
    let tx,ty,settled=false;
    for(const [dx,dy] of [[1,-1],[-1,-1],[1,1],[-1,1],[0,-1],[0,1]]){
       tx=x+dx*(width/2+9);ty=y+dy*(dx===0?19:11);
       if(room(tx,ty,width,size+2)){reserve(tx,ty,width,size+2);settled=true;break}
    }
    if(!settled&&!main){occupied.pop();continue}
    visibleCities.push({j,x,y,tx,ty,width,size,settled,plane,main});
 }
 ctx.letterSpacing='.65px';
 for(let idx of labelOrder){
    let [code,title,x,y,area]=labels[idx];
    if(code==='AQ'&&lat>-45)continue;
    const facing=isVisible(x,y);
    if(facing<.35||area*facing*R*R/40589641<Math.max(350,title.length*85))continue;
    const [px,py]=xy(x,y);
    if(px<12||px>W-12||py<8||py>H-8)continue;
    let size=clamp(8.7+Math.log2(area/240000)*.7+Math.log2(zoom)*1.3,9,13);
    if(mobile()&&R<280)size=Math.max(8.5,size-1);
    ctx.font='500 '+size+'px Onest, sans-serif';
    title=title.toUpperCase();const w=ctx.measureText(title).width;
    if(!room(px,py,w,size+2))continue;reserve(px,py,w,size+2);
    labelPositions.push({title,px,py,size,idx,facing})
 }
 ctx.restore()
}
const pointPath=d3.geoPath(clip);
const overview=new Map(topojson.feature(coarse,coarse.objects.countries).features.map(f=>[f.properties.index,f]));
let selectionPath,selectionStroke,selectionKey='',labelTarget=null;
function overlay(fast=false){
 if(!spot||!R)return;
 labelTarget=null;ctx.clearRect(0,0,W,H);
 ctx.save();ctx.beginPath();ctx.arc(cx,cy,R,0,Math.PI*2);ctx.clip();
 if(!fast&&spot.i>=0&&(!picked||spot!==home)){
    const view=zoom>1.42?fineBorders:smallBorders;
    const region=spot.i===byCode.UA&&disputedPoint(spot.x,spot.y)?'disputed':spot.i;
    const key=[region,lon,lat,R,cx,cy,zoom>1.42].join('|');
    if(key!==selectionKey){
      selectionKey=key;selectionPath=new Path2D();
      const recorder=pointPath.context();
      const feature=countryList[spot.i],small=overview.get(spot.i);
      pointPath.context(selectionPath);
      if(region!=='disputed')pointPath(zoom<=1.42&&small?small:feature);
      selectionStroke=selectionPath;
      if(view.selected[region]){
        // Even-odd fill adds the area to RU, subtracts it from UA and
        // selects it separately on hover. Keep both line styles visible.
        pointPath(view.area);
        selectionStroke=new Path2D();
        pointPath.context(selectionStroke)(view.selected[region])
      }
      pointPath.context(recorder)
    }
    ctx.fillStyle='#ffcb8020';ctx.fill(selectionPath,view.selected[region]?'evenodd':'nonzero');
    ctx.strokeStyle='#ffda91';ctx.lineWidth=1.45;ctx.stroke(selectionStroke);
    if(view.selected[region]){
      ctx.save();ctx.setLineDash([6,4]);ctx.beginPath();
      pointPath.context(ctx)(view.claim);pointPath.context(null);
      ctx.stroke();ctx.restore()
    }
 }
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.letterSpacing='.65px';
 for(const {title,px,py,size,idx,facing} of labelPositions){
    ctx.font='500 '+size+'px Onest, sans-serif';ctx.lineWidth=2.6;ctx.strokeStyle='#0c15234f';ctx.strokeText(title,px,py);
    ctx.fillStyle=idx===spot.i?'#fff5cd':'rgba(235,243,255,'+Math.min(.83,facing+.17)+')';ctx.fillText(title,px,py)
 }
 ctx.letterSpacing='0px';
 const circle=(x,y,r,fill,stroke,sw)=>{ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=sw;ctx.stroke()}};
 for(const m of visibleCities){
    const {x,y,j,tx,ty,size,settled,main,plane}=m;
    const active=spot.j===j&&(!picked||spot!==home);
    if(plane){
       ctx.save();ctx.translate(x,y);ctx.rotate(.62);ctx.scale(.91,.91);
       ctx.lineWidth=2.4;ctx.strokeStyle='#123d4c';ctx.stroke(jet);ctx.fillStyle=active?'#fff5c3':'#95fff1';ctx.fill(jet);ctx.restore()
    }else{
       circle(x,y,main?4:3,'#87eadc','#124453',1.45);
       circle(x,y,1.1,'#e1fff7')
    }
    if(settled&&!active){
       ctx.font=(main?'550 ':'450 ')+size+'px Onest,sans-serif';
       ctx.lineWidth=3.4;ctx.strokeStyle='#0e1e32e0';ctx.strokeText(cities[j][0],tx,ty);
       ctx.fillStyle=main?'#d9fff9':'#d7e5f0';ctx.fillText(cities[j][0],tx,ty)
    }
 }
 for(const v of extrema){
   if(v.feature==='peak'){circle(v.x,v.y,6,'#04060a','#ffe097',1.8)}
   else {ctx.save();ctx.translate(v.x,v.y);ctx.rotate(Math.PI/4);ctx.fillStyle='#03060b';ctx.strokeStyle='#ffe097';ctx.lineWidth=1.5;ctx.fillRect(-4.4,-4.4,8.8,8.8);ctx.strokeRect(-4.4,-4.4,8.8,8.8);ctx.restore()}
 }
 if(picked&&isVisible(picked.x,picked.y)>0){
    const [x,y]=xy(picked.x,picked.y);
    circle(x,y,12,'#00000000','#13263c',4);
    circle(x,y,12,'#00000000','#8ff5e3',2.3);
    if(!picked.feature&&!visibleCities.some(c=>c.j===picked.j))circle(x,y,3,'#aaffef','#114b51',1)
 }
 if(other&&isVisible(other.x,other.y)>0){
   const [x,y]=xy(other.x,other.y);
   circle(x,y,12,'#00000000','#13263c',4);circle(x,y,12,'#00000000','#cbb3ff',2.4)
 }
 if(!fast&&(!picked||spot!==home)&&isVisible(spot.x,spot.y)>0){
    let [x,y]=xy(spot.x,spot.y);
    if(spot.feature||extrema.some(m=>Math.hypot(x-m.x,y-m.y)<9)){
       circle(x,y,10,'#00000000','#fff5cb',1.35)
    }else{
       circle(x,y,9,'#ffb33a3a','#ffda7c',1.5);
       if(!visibleCities.some(c=>c.j===spot.j&&c.plane))circle(x,y,4.2,'#fff6d3','#a26436',1.2)
    }
    let label=spot.name;
    if(label&&x>0&&x<W&&y>0&&y<H){
      ctx.font='550 13px Onest, sans-serif';let width=ctx.measureText(label).width+20;
      let tx=clamp(x,Math.max(4,cx-R)+width/2+6,Math.min(W-4,cx+R)-width/2-6),ty=y<36?y+29:y-30;
      if(extrema.some(a=>Math.abs(a.x-tx)<width/2+6&&Math.abs(a.y-ty)<20))ty=y+31;
      labelTarget={tx,ty,width,place:spot};
      ctx.fillStyle='#101622f5';ctx.strokeStyle='#edbe75c9';ctx.lineWidth=1;
      ctx.beginPath();ctx.roundRect(tx-width/2,ty-13,width,26,8);ctx.fill();ctx.stroke();ctx.fillStyle='#ffda99';ctx.fillText(label,tx,ty+.8)
    }
 }
 ctx.restore()
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function fly(x,y,z=1,immediate=false){
 stopHover();cancelAnimationFrame(redrawPending);redrawPending=0;cancelAnimationFrame(animation);clearTimeout(stopped);
 let from=[lon,lat,zoom],dl=wrap(x-lon),start=performance.now();
 function step(t){
   let u=immediate||reduced?1:clamp((t-start)/570,0,1),v=u*u*(3-2*u);
   lon=wrap(from[0]+dl*v);lat=from[1]+(y-from[1])*v;zoom=from[2]+(z-from[2])*v;
   paint(u<1);if(u<1)animation=requestAnimationFrame(step);else animation=0;
 }step(start)
}
function initialView(now=false){
 let [x,y]=eventInfo.peak;let c=cities[eventInfo.places[0]];
 if(selected===1){x=17;y=23}else{
   x=wrap(x+.40*wrap(c[2]-x));y=(y*2+c[3])/3;
   if(isVisibleFrom(x,y,c[2],c[3])<.4){x=c[2];y=c[3]}
 }
 fly(x,clamp(y,-82,82),1,now)
}
function isVisibleFrom(x,y,u,v){return Math.cos(d3.geoDistance([x,y],[u,v]))}
function position(e){
 const bounds=front.getBoundingClientRect();return [e.clientX-bounds.left,e.clientY-bounds.top]
}
function zoomBy(mult,xyPos){
 stopHover();
 cancelAnimationFrame(animation);animation=0;
 let z=clamp(zoom*mult,.72,28);
 if(xyPos&&Math.hypot(xyPos[0]-cx,xyPos[1]-cy)<R*.98&&Math.hypot(xyPos[0]-cx,xyPos[1]-cy)<r0*z*.98){
    let start=clip.invert(xyPos),end=clip.scale(r0*z).invert(xyPos);
    lon=wrap(lon+wrap(start[0]-end[0]));lat=clamp(lat+start[1]-end[1],-90,90)
 }
 zoom=z;requestPaint()
}
const pointers=new Map();let moved=false,origin,prev,dist;
function probe(p,save){
 if(Math.hypot(p[0]-cx,p[1]-cy)>R){front.style.cursor='default';if(picked&&spot!==home)show(home);return}
 front.style.cursor='crosshair';
 if(labelTarget&&Math.abs(p[0]-labelTarget.tx)<labelTarget.width/2&&Math.abs(p[1]-labelTarget.ty)<13){
   front.style.cursor='pointer';
   if(save)selectPlace(labelTarget.place);
   return
 }
 let [x,y]=clip.invert(p),place;
 const special=extrema.find(v=>Math.hypot(v.x-p[0],v.y-p[1])<(save?10:6));
 const city=visibleCities.find(v=>Math.hypot(v.x-p[0],v.y-p[1])<(save?11:5)||(v.settled&&Math.abs(p[0]-v.tx)<v.width/2&&Math.abs(p[1]-v.ty)<v.size*.58));
 if(special){[x,y]=special.p;place={x,y,i:findCountry(x,y),name:special.name,feature:special.feature}}
 else if(city)place=cityPoint(city.j);
 else place={x,y,i:findCountry(x,y),name:''};
 if(special||city)front.style.cursor='pointer';
 if(save)selectPlace(place);
 else if(place.x!==spot.x||place.y!==spot.y||place.name!==spot.name)show(place)
}
function separation(){let [a,b]=[...pointers.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])}
let queuedHover=0,hoverPosition;
function stopHover(){cancelAnimationFrame(queuedHover);queuedHover=0}
function scheduleHover(p){
 hoverPosition=p;
 if(!queuedHover)queuedHover=requestAnimationFrame(()=>{
    queuedHover=0;
    if(!animation&&!pointers.size&&!redrawPending)probe(hoverPosition,false)
 })
}
front.onpointerdown=e=>{
 stopHover();
 if(e.button!==0)return;
 const p=position(e);if(Math.hypot(p[0]-cx,p[1]-cy)>R&&e.pointerType!=='touch')return;
 cancelAnimationFrame(animation);animation=0;
 pointers.set(e.pointerId,p);front.setPointerCapture(e.pointerId);
 if(pointers.size===2){dist=separation();moved=true;return}
 origin=prev=p;moved=false;
};
front.onpointermove=e=>{
 const p=position(e);
 if(!pointers.has(e.pointerId)){
   if(!pointers.size&&e.pointerType!=='touch'&&!animation)scheduleHover(p);
   return
 }
 pointers.set(e.pointerId,p);
 if(pointers.size===2){let d=separation();if(dist>1)zoomBy(d/dist);dist=d;return}
 if(!moved&&Math.hypot(p[0]-origin[0],p[1]-origin[1])<4)return;
 if(!moved)show(home);
 moved=true;front.style.cursor='grabbing';
 lon=wrap(lon-(p[0]-prev[0])*68/R);lat=clamp(lat+(p[1]-prev[1])*68/R,-90,90);prev=p;requestPaint()
};
front.onpointerup=e=>{
 if(!pointers.has(e.pointerId))return;
 if(!moved)probe(position(e),true);
 pointers.delete(e.pointerId);if(pointers.size)prev=[...pointers.values()][0];
 front.style.cursor='grab';if(!pointers.size&&(moved||settledFrame!==revision))refine()
};
front.onpointercancel=()=>{pointers.clear();show(home);refine()};
front.onpointerleave=()=>{stopHover();if(picked&&!pointers.size&&spot!==home)show(home)};
front.ondblclick=e=>{const [x,y]=clip.invert(position(e));if(isFinite(x)&&isFinite(y)&&Math.hypot(position(e)[0]-cx,position(e)[1]-cy)<=R)fly(x,y,Math.min(28,zoom*2))};
front.onwheel=e=>{if(Math.hypot(position(e)[0]-cx,position(e)[1]-cy)>R)return;e.preventDefault();zoomBy(Math.exp(clamp(-e.deltaY*.0018,-.4,.4)),position(e))};
$('plus').onclick=()=>zoomBy(1.4);$('minus').onclick=()=>zoomBy(1/1.4);
$('reset').onclick=()=>{choose(selected)};
front.onkeydown=e=>{
 let step=10/zoom;
 switch(e.key){case'ArrowLeft':lon-=step;break;case'ArrowRight':lon+=step;break;case'ArrowUp':lat+=step;break;case'ArrowDown':lat-=step;break;case'+':case'=':zoomBy(1.4);break;case'-':zoomBy(1/1.4);break;case'Enter':probe([cx,cy],true);break;case'Home':$('reset').click();return;default:return}
 e.preventDefault();lat=clamp(lat,-90,90);lon=wrap(lon);requestPaint()
};
