// Local solar noon, NASA POWER CERES SYN1deg hourly. Field 0 contains
// counts with >=10% cloud, field 1 all valid sunlit observations at 12 LST.
function cloudAt(x,y,m){
 if(!Number.isInteger(m)||m<1||m>12||!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(y)>90)return null;
 const pos=cell(x,y,m),count=noon.getUint16(pos*2,true),total=noon.getUint16((ncells+pos)*2,true);
 return total>=10?{count,total,value:100*count/total}:null
}
// Inverse-project a continuous field directly into the current viewport.
// The caller clips the map to the disc before compositing this layer.
const paintCloud=(()=>{
 const step=361,field=new Float32Array(step*180);
 // Fixed scale 0…100 across months to compare different eclipses fairly.
 const stops=[[76,225,191,96],[68,196,223,116],[116,132,249,139],[190,98,222,155],[237,71,132,172]];
 const ramp=new Uint8ClampedArray(1025*4),colors=new Uint32Array(ramp.buffer);
 for(let i=0;i<colors.length;i++){
    const k=Math.min(3,i>>8),f=i/256-k;
    for(let c=0;c<4;c++)ramp[i*4+c]=stops[k][c]*(1-f)+stops[k+1][c]*f
 }
 let current=0,canvas,context,image,pixels,last='';
 function prepare(m){
   for(let j=0;j<180;j++){
     const off=j*step;
     for(let i=0;i<360;i++)field[off+i]=cloudAt(i-179.5,j-89.5,m)?.value??-1;
     field[off+360]=field[off] // repeat western edge across the date line
   }
   current=m
 }
 function project(w,h,x,y,width,height){
   if(!canvas){
     canvas=document.createElement('canvas');
     context=canvas.getContext('2d')
   }
   if(!image||canvas.width!==w||canvas.height!==h){
     canvas.width=w;canvas.height=h;
     image=context.createImageData(w,h);pixels=new Uint32Array(image.data.buffer)
   }else pixels.fill(0);
   const rad=Math.PI/180,sl=Math.sin(lat*rad),cl=Math.cos(lat*rad);
   const dx=width/(w*R),dy=height/(h*R),x0=(x-cx)/R+dx*.5,y0=(cy-y)/R-dy*.5;
   const shift=((lon%360)+539.5)%360;
   for(let j=0;j<h;j++){
     const Y=y0-j*dy,yy=1-Y*Y,lim=Math.sqrt(Math.max(0,yy));
     const lo=Math.max(0,Math.floor((-lim-x0)/dx)-1),hi=Math.min(w,Math.ceil((lim-x0)/dx)+2);
     for(let i=lo;i<hi;i++){
       const X=x0+i*dx,Z=Math.sqrt(Math.max(0,yy-X*X));
       let u=shift+Math.atan2(X,Z*cl-Y*sl)/rad;
       if(u<0)u+=360;else if(u>=360)u-=360;
       const t=Y*cl+Z*sl,v=Math.max(0,Math.min(178.999999,89.5+Math.asin(Math.max(-1,Math.min(1,t)))/rad));
       const ix=u|0,iy=v|0,fx=u-ix,fy=v-iy,p=iy*step+ix;
       const a=field[p],b=field[p+1],c=field[p+step],d=field[p+step+1];
       // Interpolate values, not colours. Respect gaps at the polar boundary.
       let n;
       if(a<0||b<0||c<0||d<0){
         n=fy<.5?(fx<.5?a:b):(fx<.5?c:d);
         if(n<0)continue
       }else n=(a+(b-a)*fx)*(1-fy)+(c+(d-c)*fx)*fy;
       pixels[j*w+i]=colors[(n*(1024/100)+.5)|0]
     }
   }
   context.putImageData(image,0,0)
 }
 return function paintCloud(g,m,fast=false){
   if(!Number.isInteger(m)||m<1||m>12||!(R>0))return;
   const x=Math.max(0,cx-R),y=Math.max(0,cy-R);
   const width=Math.min(W,cx+R)-x,height=Math.min(H,cy+R)-y;
   if(!(width>0&&height>0))return;
   const scale=Math.min(1,Math.sqrt((fast?44000:215000)/(width*height)),(fast?125:285)/R);
   const w=Math.min(Math.ceil(width),Math.max(64,Math.ceil(width*scale/16)*16));
   const h=Math.min(Math.ceil(height),Math.max(64,Math.ceil(height*scale/16)*16));
   const key=[m,lon,lat,R,cx,cy,W,H,w,h].join('|');
   if(key!==last){
     if(current!==m)prepare(m);
     project(w,h,x,y,width,height);last=key
   }
   g.drawImage(canvas,x,y,width,height)
 }
})();
