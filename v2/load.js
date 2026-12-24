// Fetch the small datasets before the large atlas. Keep transient failures
// isolated to one asset and retry interrupted response bodies as well as headers.
const loading=document.querySelector('#loader span');
const progress=new Map(),expected=__SIZE_ATLAS__+3888000+1555200+__SIZE_NOON__;
function received(name,bytes){
 progress.set(name,bytes);
 const total=Array.from(progress.values()).reduce((a,b)=>a+b,0);
 loading.textContent='Загружаем атлас · '+Math.min(99,Math.floor(total*100/expected))+'%'
}
async function asset(name,length){
 const url=name==='noon.deflate'?name:'../'+name;
 for(let attempt=0;;attempt++){
   const controller=new AbortController();
   let timer;
   const extend=()=>{
     clearTimeout(timer);
     timer=setTimeout(()=>controller.abort(),90000)
   };
   try{
     extend();
     const response=await fetch(url,{signal:controller.signal,cache:attempt?'reload':'default'});
     if(!response.ok)throw Error(name+' '+response.status);
     if(!length)return await response.blob();
     const data=new Uint8Array(length);
     if(!response.body?.getReader){
       const bytes=new Uint8Array(await response.arrayBuffer());
       if(bytes.length!==length)throw Error('Incomplete '+name);
       received(name,bytes.length);return bytes
     }
     const reader=response.body.getReader();
     let offset=0;
     for(;;){
       const {done,value}=await reader.read();
       if(done)break;
       extend();
       data.set(value,offset);offset+=value.byteLength;received(name,offset)
     }
     if(offset!==length)throw Error('Incomplete '+name);
     return data
   }catch(err){
     if(attempt>=2)throw err;
     if(length)loading.textContent='Повторяем загрузку…';
     await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)))
   }finally{clearTimeout(timer)}
 }
}
const [compressedNoon,dayBytes,weather]=await Promise.all([
 asset('noon.deflate',__SIZE_NOON__),asset('clear-days.bin',1555200),asset('climate.bin',3888000)
]);
const noonBytes=fflate.inflateSync(compressedNoon);
const atlasPayload=new TextDecoder().decode(await asset('atlas.json',__SIZE_ATLAS__));
const geo=JSON.parse(atlasPayload);
if(geo.events.length!==168)throw Error('Incomplete atlas');
// Relief is optional. The vector globe remains usable while the image loads.
let atlas=null;
async function loadTerrain(){
 try{
   const blob=await asset('relief.jpg');
   atlas=await new Promise((resolve,reject)=>{
     const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob)
   });
   setupTerrain(atlas);
   if(!animation&&!pointers.size)paint(false)
 }catch{console.warn('Рельеф недоступен. Используется векторная карта.')}
}
