// Asynchronous high-resolution map. Only the current request is delivered.
// The caller owns the returned ImageBitmap and closes it after drawing.
const detailGlobe=(()=>{
 function workerBody(){
   const DEG=Math.PI/180;
   let current=0,pending=null,running=false,initialized=false,terrain,background,relief,hi,lo,rivers,pools;
   const decode=raw=>{
     if(Uint8Array.fromBase64)return Uint8Array.fromBase64(raw);
     const s=atob(raw),out=new Uint8Array(s.length);
     for(let i=0;i<s.length;i++)out[i]=s.charCodeAt(i);
     return out
   };
   const queue=new MessageChannel();
   const pause=()=>new Promise(resolve=>{queue.port1.onmessage=resolve;queue.port2.postMessage(null)});
   // Store coordinates compactly. Each short run has a bounding ball in
   // 3-D unit sphere space for conservative viewport and hemisphere culling.
   function pack(points,closed){
     const n=points.length-(closed?1:0),xy=new Float32Array(2*n);
     const blocks=new Float32Array(4*Math.ceil(n/48));
     let cap2=0;
     for(let j=0,k=0;j<n;j+=48,k+=4){
       let ax=0,ay=0,az=0,r2=0;
       for(let i=j;i<Math.min(n,j+48);i++){
         const p=points[i],a=p[0]*DEG,b=p[1]*DEG,c=Math.cos(b);
         const x=Math.cos(a)*c,y=Math.sin(a)*c,z=Math.sin(b);
         if(j>0)cap2=Math.max(cap2,(x-blocks[0])**2+(y-blocks[1])**2+(z-blocks[2])**2);
         xy[i*2]=p[0];xy[i*2+1]=p[1];
         if(i===j){ax=x;ay=y;az=z}
         else r2=Math.max(r2,(x-ax)**2+(y-ay)**2+(z-az)**2)
       }
       blocks[k]=ax;blocks[k+1]=ay;blocks[k+2]=az;blocks[k+3]=Math.sqrt(r2)+.000003;
     }
     return {xy,blocks,cap:Math.max(blocks[3],Math.sqrt(cap2)+.000004)}
   }
   function packMap(obj){
     const all=[];
     for(const f of obj.features){
       const g=f.geometry,p=f.properties||{},polygon=g.type.endsWith('Polygon');
       const rows=g.type.startsWith('Multi')?g.coordinates:[g.coordinates];
       for(const row of rows)all.push({lines:polygon?row.map(r=>pack(r,true)):[pack(row,false)],zoom:p.zoom||0,rank:p.rank||0});
     }
     return all
   }
   function decodeMap(raw){
     const {world,coarse,water,labels}=JSON.parse(new TextDecoder().decode(fflate.inflateSync(decode(raw))));
     const worldMap=t=>({
       land:packMap(topojson.feature(t,t.objects.land)),
       borders:nationalBorders(t,labels).coordinates.map(r=>({lines:[pack(r,false)]}))
     });
     hi=worldMap(world);lo=worldMap(coarse);
     rivers=packMap(topojson.feature(water,water.objects.rivers));
     pools=packMap(topojson.feature(water,water.objects.lakes))
   }
   async function loadRelief(uri){
     const blob=new Blob([decode(uri.slice(uri.indexOf(',')+1))],{type:'image/jpeg'});
     const image=await createImageBitmap(blob),w=image.width,h=image.height;
     const shade=new Uint8Array(w*h),c=new OffscreenCanvas(w,96),g=c.getContext('2d',{willReadFrequently:true});
     for(let y=0;y<h;y+=96){
       const rows=Math.min(96,h-y);
       g.drawImage(image,0,y,w,rows,0,0,w,rows);
       const rgb=g.getImageData(0,0,w,rows).data;
       for(let i=0,k=y*w;i<rgb.length;i+=4)shade[k++]=rgb[i]
     }
     image.close();c.width=c.height=1;
     return {shade,w,h}
   }
   // The D3 stream handles polygon winding, polar caps and limb clipping.
   // Far-away runs are shortened to their endpoints, never joined over gaps.
   function outline(camera,groups,polygon,filter){
     const {projection,ux,uy,uz,zmin}=camera,path=new Path2D();
     let first;
     const stream=projection.stream({
       polygonStart(){},polygonEnd(){},lineStart(){first=true},
       point(x,y){if(first){path.moveTo(x,y);first=false}else path.lineTo(x,y)},
       lineEnd(){if(polygon&&!first)path.closePath()}
     });
     for(const group of groups){
       if(filter&&!filter(group))continue;
       const outside=({blocks:b,cap})=>cap<1.35&&b[0]*ux+b[1]*uy+b[2]*uz+cap<zmin;
       if(outside(group.lines[0]))continue;
       if(polygon)stream.polygonStart();
       for(const line of group.lines){
         if(line!==group.lines[0]&&outside(line))continue;
         const {xy,blocks}=line,n=xy.length;
         stream.lineStart();
         for(let bi=0,i=0;bi<blocks.length;bi+=4,i+=96){
           const end=Math.min(n,i+96);
           const z=blocks[bi]*ux+blocks[bi+1]*uy+blocks[bi+2]*uz;
           const radius=blocks[bi+3];
           if((!polygon||n>=1800)&&end-i>8&&radius<.45&&z+radius<zmin){
             stream.point(xy[i],xy[i+1]);
             stream.point(xy[end-2],xy[end-1]);
           }else{
             for(let k=i;k<end;k+=2)stream.point(xy[k],xy[k+1])
           }
         }
         stream.lineEnd();
       }
       if(polygon)stream.polygonEnd()
     }
     return path
   }
   async function shadeLand(view,id,g,land){
     const {R,W,H,cx,cy,lon,lat,dpr}=view,{shade,w,h}=terrain;
     const x=Math.max(0,cx-R),y=Math.max(0,cy-R);
     const width=Math.min(W,cx+R)-x,height=Math.min(H,cy+R)-y;
     const scale=Math.min(dpr,1450/height,Math.sqrt(4500000/(width*height)));
     const a=Math.ceil(width*scale),b=Math.ceil(height*scale);
     if(!relief)relief=new OffscreenCanvas(a,b);
     if(relief.width!==a||relief.height!==b){relief.width=a;relief.height=b}
     const t=relief.getContext('2d'),image=t.createImageData(a,b),pixels=image.data;
     const sl=Math.sin(lat*DEG),cl=Math.cos(lat*DEG),f=w/(2*Math.PI),u0=(lon/360+1.5)*w-.5;
     const powerOfTwo=(w&(w-1))===0;
     const dx=width/(a*R),dy=height/(b*R),x0=(x-cx)/R+.5*dx,y0=(cy-y)/R-.5*dy;
     let tick=performance.now();
     for(let j=0;j<b;j++){
       if(!(j&31)&&performance.now()-tick>12){
         await pause();if(id!==current)return false;tick=performance.now()
       }
       const Y=y0-j*dy,yy=1-Y*Y,limit=Math.sqrt(Math.max(0,yy));
       let i=Math.max(0,Math.floor((-limit-x0)/dx)-1),stop=Math.min(a,Math.ceil((limit-x0)/dx)+2);
       let X=x0+i*dx,Z=Math.sqrt(Math.max(0,yy-X*X)),vLat=Y*cl+Z*sl;
       let u=u0+Math.atan2(X,Z*cl-Y*sl)*f,v=h/2-.5-Math.asin(Math.max(-1,Math.min(1,vLat)))*f;
       while(i<stop){
         // Shorter spans maintain sub-texel accuracy near poles and horizon.
         const n=Math.min(stop-i,Math.max(1,Math.min(24,(.018/dx*Z*Z*Math.sqrt(Math.max(0,1-vLat*vLat)))|0)));
         const nx=x0+(i+n)*dx,nz=Math.sqrt(Math.max(0,yy-nx*nx));
         vLat=Y*cl+nz*sl;
         const nu=u0+Math.atan2(nx,nz*cl-Y*sl)*f,nv=h/2-.5-Math.asin(Math.max(-1,Math.min(1,vLat)))*f;
         const delta=nu-u,du=(delta>w/2?delta-w:delta<-w/2?delta+w:delta)/n,dv=(nv-v)/n;
         for(let k=(j*a+i)*4,end=k+4*n;k<end;k+=4,u+=du,v+=dv,X+=dx){
           const row=Math.min(h-1.00001,Math.max(0,v)),ix=u|0,iy=row|0;
           const col=powerOfTwo?ix&(w-1):ix%w,p=iy*w+col,q=col===w-1?p-w+1:p+1;
           const fx=u-ix,fy=row-iy;
           const gray=(shade[p]*(1-fx)+shade[q]*fx)*(1-fy)+(shade[p+w]*(1-fx)+shade[q+w]*fx)*fy;
           const z=Math.sqrt(Math.max(0,yy-X*X)),sun=Math.min(1.22,Math.max(.15,.19+z*.85+.33*Y-.18*X));
           const d=(gray-206)*.77,m=(1-z)*(1-z),edge=m*m;
           pixels[k]=(66+d*.75)*sun+edge*49;pixels[k+1]=(96+d*.82)*sun+edge*109;
           pixels[k+2]=(114+d*.92)*sun+edge*164;pixels[k+3]=255
         }
         X=nx;Z=nz;u=nu;v=nv;i+=n
       }
     }
     t.putImageData(image,0,0);
     g.save();g.clip(land);g.drawImage(relief,x,y,width,height);g.restore();
     return true
   }
   async function frame(view,id){
     const {W,H,R,cx,cy,zoom,lon,lat,dpr}=view;
     const width=Math.round(W*dpr),height=Math.round(H*dpr);
     if(!background)background=new OffscreenCanvas(width,height);
     if(background.width!==width||background.height!==height){background.width=width;background.height=height}
     const g=background.getContext('2d',{alpha:false,willReadFrequently:true});
     g.setTransform(dpr,0,0,dpr,0,0);
     const sea=g.createRadialGradient(cx-R*.24,cy-R*.48,0,cx,cy,R);
     sea.addColorStop(0,'#1c4066');sea.addColorStop(.7,'#0e2843');sea.addColorStop(1,'#050f1e');
     g.fillStyle=sea;g.fillRect(0,0,W,H);
     const far=Math.hypot(Math.max(cx,W-cx)+8,Math.max(cy,H-cy)+8)/R;
     const camera={
       projection:d3.geoOrthographic().clipAngle(89.9995).precision(.22)
         .translate([cx,cy]).scale(R).rotate([-lon,-lat,0]).clipExtent([[-4,-4],[W+4,H+4]]),
       ux:Math.cos(lon*DEG)*Math.cos(lat*DEG),uy:Math.sin(lon*DEG)*Math.cos(lat*DEG),uz:Math.sin(lat*DEG),
       zmin:Math.sqrt(Math.max(0,1-far*far))
     };
     const world=zoom>1.42?hi:lo;
     const coast=outline(camera,world.land,true);
     await pause();if(current!==id)return;
     if(!await shadeLand(view,id,g,coast))return;
     await pause();if(current!==id)return;
     g.lineJoin='round';g.lineCap='round';
     const level=zoom<1.6?1.6:zoom<3?3:zoom<5?4:zoom<9?5:zoom<15?6.3:9;
     const stroke=(path,color,w)=>{g.strokeStyle=color;g.lineWidth=w;g.stroke(path)};
     stroke(outline(camera,rivers,false,r=>r.zoom<=level&&r.rank<=level+2),zoom<2?'#8cc6da58':'#78b9d1ab',zoom<2?.65:1);
     const lakes=outline(camera,pools,true,r=>r.zoom<=level+.8);
     g.fillStyle='#183b59';g.fill(lakes);stroke(lakes,'#92c4d99e',.6);
     stroke(coast,'#a5cbeb88',.78);
     stroke(outline(camera,world.borders,false),'#cfdeec94',.87);
     await pause();if(current!==id)return;
     const bitmap=background.transferToImageBitmap();
     postMessage({id,bitmap},[bitmap])
   }
   async function drain(){
     if(!initialized||running)return;
     running=true;
     while(pending){
       const item=pending;pending=null;
       try{await frame(item.view,item.id)}
       catch(_){if(item.id===current)postMessage({id:current,bitmap:null})}
     }
     running=false
   }
   self.onmessage=async({data})=>{
     if(data.init){
       try{
         decodeMap(data.raw);data.raw=null;
         terrain=await loadRelief(data.image);data.image=null;
         initialized=true;drain()
       }catch(_){postMessage({failed:true})}
       return
     }
     current=data.id;
     pending=data.view?data:null;
     drain()
   };
 }
 let worker=null,disabled=false,seq=0,active=null;
 function fail(){
   disabled=true;worker?.terminate();worker=null;
   const request=active;active=null;
   if(request)request.callback(null)
 }
 function init(){
   if(disabled)return false;
   if(worker)return true;
   if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap!=='function'||
      typeof atlasPayload!=='string'||typeof atlas!=='string')return false;
   const vendor=$('vendor')?.textContent;
   if(!vendor)return false;
   try{
     const src=new Blob([vendor,'\n;',nationalBorders.toString(),'\n;(',workerBody.toString(),')();'],{type:'text/javascript'});
     const url=URL.createObjectURL(src);
     try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
     worker.onerror=e=>{e.preventDefault();fail()};
     worker.onmessageerror=fail;
     worker.onmessage=({data})=>{
       if(data.failed){fail();return}
       if(active&&active.id===data.id){
         const request=active;active=null;
         request.callback(data.bitmap)
       }else data.bitmap?.close()
     };
     worker.postMessage({init:true,raw:atlasPayload,image:atlas});
     return true
   }catch(_){fail();return false}
 }
 function render(view,callback){
   if(!view||!(view.W>0&&view.H>0&&view.R>0&&view.dpr>0)||typeof callback!=='function'||!init())return false;
   const id=++seq;active={id,callback};
   try{worker.postMessage({id,view});return true}
   catch(_){active=null;fail();return false}
 }
 function cancel(){
   if(!active)return;
   active=null;
   if(worker)worker.postMessage({id:++seq})
 }
 return {render,cancel,warm:init};
})();
