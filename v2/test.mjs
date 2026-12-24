import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
const read=f=>readFileSync(new URL(f,import.meta.url));
const html=read((process.argv[2]||'umbra-v2.html')).toString();
const blocks=html.split(/<script(?: id="vendor")?>/).slice(1).map(s=>s.split('</script>')[0]);
assert.equal(blocks.length,2);
const scope={atob,TextDecoder,TextEncoder,Uint8Array};
runInNewContext(blocks[0],scope);
const init=blocks[1].slice(0,blocks[1].indexOf('const $='));
const cloud=read('cloud.js').toString().split('// Inverse-project')[0];
const {geo,localPhase,weather,climateAt,clearAt,dayCloudAt,dayBytes,daysAt,noon,ncells,cloudAt,safety,fares}=
 runInNewContext(init+'\n'+cloud+';({geo,localPhase,weather,climateAt,clearAt,dayCloudAt,dayBytes,daysAt,noon,ncells,cloudAt,safety,fares})',scope);
const hash=x=>createHash('sha256').update(x).digest('hex');
assert.equal(hash(JSON.stringify(geo)),hash(read('../atlas.json')));
assert.equal(hash(weather),hash(read('../climate.bin')));
assert.equal(hash(dayBytes),hash(read('../clear-days.bin')));
assert.equal(geo.events.length,168);
assert.equal(geo.events[0].date,'2027-02-06');
assert.equal(geo.events.at(-1).date,'2100-09-04');
assert.equal(geo.labels.length,geo.world.objects.countries.geometries.length);
const dates=JSON.parse(read('noon-dates.json'));
assert.equal(dates.length,1440);
assert.equal(new Set(dates).size,1440);
for(let y=2001;y<=2020;y++)for(let m=1;m<=12;m++){
 const days=new Date(Date.UTC(y,m,0)).getUTCDate();
 const sample=dates.filter(d=>+d.slice(0,4)===y&&+d.slice(5,7)===m).map(d=>+d.slice(8));
 for(let k=0;k<3;k++)assert.equal(sample.filter(d=>d>days*k/3&&d<=days*(k+1)/3).length,2);
}
for(let i=0;i<ncells;i++){
 const count=noon.getUint16(i*2,true),total=noon.getUint16((ncells+i)*2,true);
 assert(count<=total&&total<=120)
}
assert.equal(cloudAt(32.6396,25.6872,8).value,15);
assert.equal(cloudAt(-4.42,36.72,8).value,45);
assert.equal(cloudAt(-5.81,35.76,8).count,71);
assert.equal(cloudAt(-5.81,35.76,8).total,120);
assert.equal(cloudAt(15.63,78.22,1),null);
assert.equal(cloudAt(0,0,13),null);
assert.deepEqual(cloudAt(180,0,3),cloudAt(-180,0,3));
for(const [level,url] of Object.values(safety.countries)){
 assert([1,2,3,4].includes(level));
 assert(['https://travel.state.gov','https://www.safetravel.govt.nz'].includes(new URL(url).origin));
}
for(const [id,n] of Object.entries(safety.near))assert(geo.cities[id]&&Number.isInteger(n)&&n>=0);
for(const [route,prices] of Object.entries(fares.samples)){
 assert(/^[A-Z]{3}$/.test(route)&&prices.length>=2&&prices.every(v=>Number.isInteger(v)&&v>0));
 assert.equal(fares.prices[route],Math.round(prices.reduce((a,b)=>a+b)/prices.length))
}
assert.equal(fares.prices.LXR,42398);
assert.equal(fares.prices.AGP,43306);
let n=0,previous='';
for(const e of geo.events){
 assert(e.date>previous && e.partial.length>3 && e.places.length===3);
 previous=e.date;
 assert(e.type==='P'||e.band.length>3);
 const maximum=localPhase(e.date,...e.peak);
 assert.notEqual(maximum.phase,'N',e.date);
 for(const id of new Set([...e.core,...e.places,...e.near])){
   const [,code,x,y]=geo.cities[id],p=localPhase(e.date,x,y);
   assert.notEqual(p.phase,'N',e.date+' '+id);
   const distance=Math.hypot(p.xZenith,p.yZenith);
   assert(p.radiusRatio>.8&&p.radiusRatio<1.2);
   assert(Math.abs(distance-Math.hypot(p.xMoon,p.yMoon))<1e-12);
   if(p.phase==='P'){
     assert(Math.abs(distance-(1+p.radiusRatio-2*p.magnitude))<1e-12);
   }else{
     assert(distance<=Math.abs(1-p.radiusRatio));
     assert.equal(p.radiusRatio>1,p.phase==='T');
   }
   if(e.core.includes(id))assert(['T','A'].includes(p.phase));
   assert(p.dayOffset>=-1&&p.dayOffset<=1);
   n++;
 }
 if(e.longest){
   assert.equal(e.maxDuration,e.longest.duration);
   assert(['T','A'].includes(localPhase(e.date,...e.longest.point).phase));
 }
}
const luxor=[32.6396,25.6872];
assert.equal(localPhase('2027-08-02',...luxor).phase,'T');
assert.equal(localPhase('2027-08-02',31.24,30.05).phase,'P');
assert.equal(localPhase('2027-08-02',139.69,35.68).phase,'N');
assert.equal(climateAt(...luxor,8).temp,32.5);
assert.equal(clearAt(...luxor,8),75);
assert.equal(dayCloudAt(...luxor,8),8);
assert.equal(daysAt(...luxor,8),23.35);
assert.equal(daysAt(-4.42,36.72,8),9.95);
assert.equal(daysAt(-5.81,35.76,8),9.75);
assert.equal(daysAt(15.63,78.22,6),.05);
assert.equal(daysAt(15.63,78.22,8),0);
assert.equal(daysAt(15.63,78.22,1),null);
const detail=localPhase('2027-08-02',...luxor,true);
assert(detail.start.time < detail.time && detail.end.time > detail.time);
assert(detail.altitude>65&&detail.altitude<=90);
console.log('Verified',geo.events.length,'eclipses,',n,'event-location pairs,',geo.cities.length,'places,',geo.cities.filter(c=>c[6]).length,'have an airport within 60 km.');
