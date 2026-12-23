// During interaction, inverse-project a cached, seamless geographic bitmap.
// Keep the full-resolution vector renderer for the final stationary frame.
const fastGlobe=(()=>{
 const tw=4096,th=tw/2,pi=Math.PI,rad=pi/180;
 let pixels,accelerator,building=false,failed=false,ready=false;
 const canvas=()=>document.createElement('canvas');
 const schedule=fn=>typeof requestIdleCallback==='function'?requestIdleCallback(fn,{timeout:160}):setTimeout(fn,16);
 // The source is already split at the antimeridian. Avoid stroking the
 // artificial cut at ±180° when building the coastline and country mask.
 function* bake(){
   const c=canvas();c.width=tw;c.height=th;
   const a=c.getContext('2d',{alpha:false,willReadFrequently:true});
   const polys=o=>o.type==='FeatureCollection'?o.features.flatMap(polys):
     o.type==='Feature'?polys(o.geometry):o.type==='MultiPolygon'?o.coordinates:[o.coordinates];
   const coasts=polys(land);
   const detail=waterByZoom[3],pools=polys(detail.lakes);
   const streams=detail.rivers.features.flatMap(f=>f.geometry.type==='MultiLineString'?f.geometry.coordinates:[f.geometry.coordinates]);
   function* draw(rows,mode,color,width){
     a.lineJoin='round';a.lineCap='round';a.lineWidth=width||1;
     a.strokeStyle=color;a.fillStyle=color;
     const fill=mode==='fill';
     let count=0,start=performance.now();
     a.beginPath();
     for(const row of rows){
       for(const ring of (fill?row:[row])){
         if(!ring.length)continue;
         let x=(ring[0][0]+180)*tw/360;
         a.moveTo(x,(90-ring[0][1])*th/180);
         for(let j=1;j<ring.length;j++){
           const p=ring[j],u=(p[0]+180)*tw/360,v=(90-p[1])*th/180;
           if(!fill&&((u<.001&&x<.001)||(u>tw-.001&&x>tw-.001)))a.moveTo(u,v);
           else a.lineTo(u,v);
           x=u;
         }
         if(fill)a.closePath();
         count+=ring.length;
       }
       if(count>=16000){
         if(fill)a.fill();else a.stroke();
         a.beginPath();count=0;
         if(performance.now()-start>4){yield;start=performance.now()}
       }
     }
     if(fill)a.fill();else a.stroke();
     yield;
   }
   yield* draw(coasts,'fill','#ff0000');
   yield* draw(pools,'fill','#000073');
   a.globalCompositeOperation='lighter';
   yield* draw(streams,'line','#0000ee',.86);
   yield* draw(pools.flat(),'line','#008800',1.18);
   yield* draw(coasts.flat(),'line','#00c200',1.8);
   yield* draw(mesh.coordinates,'line','#00fa00',1.91);
   // R = land, G = coast and borders, B = water layer, A = shaded relief.
   const data=a.getImageData(0,0,tw,th).data;
   c.width=c.height=1;
   yield;
   const {shade,w,h}=texture;
   for(let j=0;j<th;j++){
     let k=j*tw*4+3;
     if(w===2*tw&&h===2*th){
       for(let i=0,p=j*2*w;i<tw;i++,p+=2,k+=4)
         data[k]=(shade[p]+shade[p+1]+shade[p+w]+shade[p+w+1]+2)>>2;
     }else{
       for(let i=0,p=Math.floor((j+.5)*h/th)*w;i<tw;i++,k+=4)
         data[k]=shade[p+Math.floor((i+.5)*w/tw)];
     }
     if((j&511)===511)yield;
   }
   pixels=new Uint8Array(data.buffer);ready=true;
   yield;
   try{accelerator=gpu()}catch(_){accelerator=null}
 }
 function warm(){
   if(building||failed||ready||!texture?.shade)return;
   building=true;
   const work=bake();
   function step(){
     try{
       const start=performance.now();
       do{if(work.next().done){building=false;return}}while(performance.now()-start<5);
       schedule(step)
     }catch(_){failed=!pixels;building=false}
   }
   schedule(step);
 }
 function gpu(){
   const c=canvas();
   const gl=c.getContext('webgl2',{alpha:false,depth:false,stencil:false,antialias:false,preserveDrawingBuffer:false,failIfMajorPerformanceCaveat:true});
   if(!gl||gl.getParameter(gl.MAX_TEXTURE_SIZE)<tw)return null;
   const program=gl.createProgram();
   function shader(type,src){
     const sh=gl.createShader(type);
     gl.shaderSource(sh,'#version 300 es\n'+src);gl.compileShader(sh);
     gl.attachShader(program,sh);gl.deleteShader(sh);
   }
   shader(gl.VERTEX_SHADER,`
   void main(){
     vec2 v=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
     gl_Position=vec4(2.0*v-1.0,0.0,1.0);
   }`);
   shader(gl.FRAGMENT_SHADER,`
   precision highp float;
   uniform sampler2D chart;
   uniform vec4 view;
   uniform vec4 camera;
   uniform vec2 style;
   out vec4 outColor;
   void main(){
     vec2 p=gl_FragCoord.xy*view.xy+view.zw;
     float z=sqrt(max(0.,1.-dot(p,p)));
     float v=p.y*camera.y+z*camera.x;
     float x=z*camera.y-p.y*camera.x;
     float u=atan(p.x,x)*.15915494309+camera.z;
     vec2 uv=vec2(u,.5-asin(clamp(v,-1.,1.))*.31830988618);
     // Explicit mip level avoids a false wrap discontinuity at the dateline.
     float lod=max(0.,camera.w-.5*log2(max(.045,z)));
     vec4 m=textureLod(chart,uv,lod);
     vec2 l=vec2(-.24,.48),q=p-l;
     float k=dot(q,l),t=clamp((k+sqrt(k*k+.712*dot(q,q)))/.712,0.,1.);
     vec3 sea=mix(vec3(28.,64.,102.),vec3(14.,40.,67.),min(1.,t/.7));
     sea=mix(sea,vec3(5.,15.,30.),max(0.,(t-.7)/.3));
     float sun=clamp(.19+z*.85+.33*p.y-.18*p.x,.15,1.22);
     float edge=(1.-z)*(1.-z);
     vec3 ground=(vec3(66.,96.,114.)+(m.a*255.-206.)*.77*vec3(.75,.82,.92))*sun+edge*edge*vec3(49.,109.,164.);
     float landMix=clamp(.5+(m.r-.5)*style.x,0.,1.);
     vec3 color=mix(sea,ground,landMix);
     color=mix(color,mix(vec3(24.,59.,89.),vec3(120.,185.,209.),landMix),min(1.,m.b*mix(2.22,.58,landMix)));
     color=mix(color,vec3(194.,218.,239.),min(.62,m.g*style.y));
     outColor=vec4(color/255.,1.);
   }`);
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
   gl.useProgram(program);
   const view=gl.getUniformLocation(program,'view'),camera=gl.getUniformLocation(program,'camera'),style=gl.getUniformLocation(program,'style');
   const mapTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,mapTex);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,tw,th,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   gl.generateMipmap(gl.TEXTURE_2D);
   if(gl.getError()!==gl.NO_ERROR)return null;
   c.addEventListener('webglcontextlost',()=>{accelerator=null});
   return (g,x,y,w,h)=>{
     if(gl.isContextLost())return false;
     const scale=Math.min(dpr,1.5,Math.sqrt(1500000/(w*h)));
     const a=Math.ceil(w*scale/32)*32,b=Math.ceil(h*scale/32)*32;
     if(c.width!==a||c.height!==b){c.width=a;c.height=b;gl.viewport(0,0,a,b)}
     gl.uniform4f(view,w/(a*R),h/(b*R),(x-cx)/R,(cy-y-h)/R);
     gl.uniform4f(camera,Math.sin(lat*rad),Math.cos(lat*rad),lon/360+.5,Math.log2(tw/(2*pi*R*scale)));
     gl.uniform2f(style,Math.max(1,Math.min(12,R*2*pi/tw)),Math.min(2.1,Math.max(.22,320/R)));
     gl.drawArrays(gl.TRIANGLES,0,3);
     g.drawImage(c,x,y,w,h);
     return true;
   };
 }
 const out=canvas(),context=out.getContext('2d',{alpha:true});
 let image,buffer,budget=265000;
 // Project short spans and interpolate in geographic space. Near the limb
 // and poles shorten the spans to keep coastlines attached to the globe.
 function cpu(g,x,y,w,h){
   const start=performance.now();
   const scale=Math.min(1.05,Math.sqrt(budget/(w*h)));
   const a=Math.ceil(w*scale/16)*16,b=Math.ceil(h*scale/16)*16;
   if(!image||out.width!==a||out.height!==b){
     out.width=a;out.height=b;image=context.createImageData(a,b);buffer=new Uint32Array(image.data.buffer)
   }else buffer.fill(0);
   const sin=Math.sin(lat*rad),cos=Math.cos(lat*rad),u0=(lon/360+.5)*tw+tw-.5,f=tw/(2*pi);
   const dx=w/(a*R),dy=h/(b*R),x0=(x-cx)/R+.5*dx,y0=(cy-y)/R-.5*dy;
   const boost=Math.min(2.1,Math.max(.22,320/R)),sharp=Math.max(1,Math.min(12,R/f));
   for(let j=0;j<b;j++){
     const Y=y0-j*dy,yy=1-Y*Y,lim=Math.sqrt(Math.max(0,yy));
     let i=Math.max(0,Math.floor((-lim-x0)/dx)-1),stop=Math.min(a,Math.ceil((lim-x0)/dx)+2);
     let X=x0+i*dx,Z=Math.sqrt(Math.max(0,yy-X*X)),vLat=Y*cos+Z*sin;
     let u=u0+Math.atan2(X,Z*cos-Y*sin)*f,v=th/2-.5-Math.asin(Math.max(-1,Math.min(1,vLat)))*f;
     while(i<stop){
       const n=Math.min(stop-i,Z<.14||Math.abs(vLat)>.997?1:Z<.32||Math.abs(vLat)>.98?3:Z<.55?5:9);
       const nx=x0+(i+n)*dx,nz=Math.sqrt(Math.max(0,yy-nx*nx));
       vLat=Y*cos+nz*sin;
       const nu=u0+Math.atan2(nx,nz*cos-Y*sin)*f,nv=th/2-.5-Math.asin(Math.max(-1,Math.min(1,vLat)))*f;
       const delta=nu-u,du=(delta>tw/2?delta-tw:delta<-tw/2?delta+tw:delta)/n,dv=(nv-v)/n;
       const z=(Z+nz)*.5,sun=Math.max(.15,Math.min(1.22,.19+z*.85+.33*Y-.09*(X+nx)));
       const e=(1-z)*(1-z),edge=e*e;
       const stopK=j*a+i+n;
       for(let k=j*a+i;k<stopK;k++,u+=du,v+=dv){
         const row=Math.min(th-1.00001,Math.max(0,v)),ix=u|0,iy=row|0;
         const p=((iy<<12)+(ix&4095))<<2,q=(ix&4095)===4095?p-16380:p+4;
         const r=p+16384,s=q+16384;
         if(!(pixels[p]|pixels[q]|pixels[r]|pixels[s]|pixels[p+1]|pixels[q+1]|pixels[r+1]|pixels[s+1]|pixels[p+2]))continue;
         const fx=u-ix,fy=row-iy,m0=(1-fx)*(1-fy),m1=fx*(1-fy),m2=(1-fx)*fy,m3=fx*fy;
         const cover=pixels[p]*m0+pixels[q]*m1+pixels[r]*m2+pixels[s]*m3;
         const border=Math.min(.62,(pixels[p+1]*m0+pixels[q+1]*m1+pixels[r+1]*m2+pixels[s+1]*m3)*boost/255);
         const hydro=(pixels[p+2]*m0+pixels[q+2]*m1+pixels[r+2]*m2+pixels[s+2]*m3)/255;
         const grain=(pixels[p+3]*m0+pixels[q+3]*m1+pixels[r+3]*m2+pixels[s+3]*m3-206)*.77;
         const landMix=Math.max(0,Math.min(1,.5+(cover/255-.5)*sharp));
         const water=Math.min(1,hydro*(2.22-1.64*landMix));
         let rr=(66+grain*.75)*sun+edge*49,gg=(96+grain*.82)*sun+edge*109,bb=(114+grain*.92)*sun+edge*164;
         rr+=(24+96*landMix-rr)*water;gg+=(59+126*landMix-gg)*water;bb+=(89+120*landMix-bb)*water;
         rr+=(194-rr)*border;gg+=(218-gg)*border;bb+=(239-bb)*border;
         const alpha=255*(1-(1-landMix)*(1-border)*(1-water));
         buffer[k]=(alpha<<24)|(Math.min(255,Math.max(0,bb))<<16)|(Math.min(255,Math.max(0,gg))<<8)|(Math.min(255,Math.max(0,rr))|0)
       }
       X=nx;Z=nz;u=nu;v=nv;i+=n
     }
   }
   const sea=g.createRadialGradient(cx-R*.24,cy-R*.48,0,cx,cy,R);
   sea.addColorStop(0,'#1c4066');sea.addColorStop(.7,'#0e2843');sea.addColorStop(1,'#050f1e');
   g.fillStyle=sea;g.fillRect(x,y,w,h);
   context.putImageData(image,0,0);g.drawImage(out,x,y,w,h);
   const elapsed=performance.now()-start;
   if(elapsed>10.5)budget=Math.max(128000,budget*.83);
   else if(elapsed<5&&a*b>budget*.92)budget=Math.min(430000,budget*1.08);
   return true
 }
 function draw(g){
   if(!ready){warm();return false}
   const x=Math.max(0,cx-R),y=Math.max(0,cy-R);
   const w=Math.min(W,cx+R)-x,h=Math.min(H,cy+R)-y;
   if(!(w>0&&h>0))return false;
   if(accelerator){
     try{if(accelerator(g,x,y,w,h))return true}catch(_){}
     accelerator=null;
   }
   return cpu(g,x,y,w,h);
 }
 let checks=0;
 function waitForRelief(){if(texture?.shade)warm();else if(++checks<160)setTimeout(waitForRelief,100)}
 setTimeout(waitForRelief,0);
 return {draw,warm,get mode(){return accelerator?'gpu':ready?'cpu':failed?'failed':'preparing'}};
})();
