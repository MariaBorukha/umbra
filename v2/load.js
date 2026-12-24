// Reuse the read-only geographic and climate assets of the original atlas.
async function asset(name,kind){
 const response=await fetch(name==='noon.deflate'?name:'../'+name);
 if(!response.ok)throw Error(name+' '+response.status);
 if(kind==='jpeg'){
   const blob=await response.blob();
   return new Promise((resolve,reject)=>{
     const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob)
   })
 }
 return kind==='text'?response.text():new Uint8Array(await response.arrayBuffer())
}
const [atlasPayload,atlas,weather,dayBytes,compressedNoon]=await Promise.all([
 asset('atlas.json','text'),asset('relief.jpg','jpeg'),asset('climate.bin'),asset('clear-days.bin'),asset('noon.deflate')
]);
const noonBytes=fflate.inflateSync(compressedNoon);
const geo=JSON.parse(atlasPayload);
if(geo.events.length!==168||weather.length!==3888000||dayBytes.length!==1555200)throw Error('Incomplete atlas');
