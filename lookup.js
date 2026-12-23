// The atlas splits polygons at ±180° and closes Antarctica along −90°.
// Index short runs of adjacent edges by longitude, without copying coordinates.
const findCountry=(()=>{
  const step=12, scale=8, bins=Array.from({length:360*scale+1},()=>[]);
  const rings=[], polygon=[], owner=[];
  const bin=x=>((x+180)*scale)|0;
  for(let i=0;i<countryList.length;i++){
    const g=countryList[i].geometry;
    const parts=g.type==='Polygon'?[g.coordinates]:g.coordinates;
    for(const part of parts){
      const id=owner.push(i)-1;
      for(const ring of part){
        const r=rings.push(ring)-1;
        polygon.push(id);
        for(let j=0;j<ring.length-1;j+=step){
          let lo=ring[j][0],hi=lo;
          const end=Math.min(j+step,ring.length-1);
          for(let k=j+1;k<=end;k++){
            const x=ring[k][0];
            if(x<lo)lo=x;
            if(x>hi)hi=x;
          }
          // High 16 bits select the ring, low 16 the first vertex.
          const code=(r<<16)|j;
          for(let k=bin(lo),last=bin(hi);k<=last;k++)bins[k].push(code);
        }
      }
    }
  }
  // Compact lists into a single array. Only the offsets and runs survive setup.
  const offsets=new Uint32Array(bins.length+1);
  for(let i=0;i<bins.length;i++)offsets[i+1]=offsets[i]+bins[i].length;
  const runs=new Uint32Array(offsets[bins.length]);
  for(let i=0;i<bins.length;i++)runs.set(bins[i],offsets[i]);
  // Spherical crossing of the query meridian with the minor great-circle
  // arc AB. Keep D3's normalization order and tie rule at shared vertices.
  function crosses(a,b,s,c,phi){
    const l=a[0]*DEG, m=b[0]*DEG, u=a[1]*DEG, v=b[1]*DEG;
    const cu=Math.cos(u),cv=Math.cos(v);
    const ax=cu*Math.cos(l),ay=cu*Math.sin(l),az=Math.sin(u);
    const bx=cv*Math.cos(m),by=cv*Math.sin(m),bz=Math.sin(v);
    let x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx;
    const h=Math.sqrt(x*x+y*y+z*z);
    x/=h;y/=h;z/=h;
    const ix=-c*z,iy=-s*z,iz=s*y+c*x;
    const t=iz/Math.sqrt(ix*ix+iy*iy+iz*iz);
    const lat=(m>=l?-1:1)*Math.asin(Math.max(-1,Math.min(1,t)));
    return phi>lat||(phi===lat&&(x!==0||y!==0));
  }
  return (x,y)=>{
    if(!Number.isFinite(x)||!(y>=-90&&y<=90))return -1;
    if(Math.abs(x)>180)x=Math.sign(x)*((Math.abs(x)+180)%360-180);
    const phi=y*DEG;
    if(Math.abs(Math.sin(phi))===1)return -1;
    const l=x*DEG,s=Math.sin(l),c=Math.cos(l),bucket=bin(x);
    let prev=-1,inside=false;
    for(let i=offsets[bucket];i<offsets[bucket+1];i++){
      const code=runs[i],r=code>>>16,p=polygon[r];
      if(p!==prev){
        if(inside)return owner[prev];
        prev=p;
      }
      const ring=rings[r],start=code&65535,end=Math.min(start+step,ring.length-1);
      let a=ring[start],east=a[0]*DEG>=l;
      for(let j=start+1;j<=end;j++){
        const b=ring[j],next=b[0]*DEG>=l;
        if(east!==next&&crosses(a,b,s,c,phi))inside=!inside;
        a=b;east=next;
      }
    }
    return inside?owner[prev]:-1;
  }
})();
