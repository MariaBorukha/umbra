import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
const read=f=>readFileSync(new URL(f,import.meta.url));
const html=read('index.html').toString();
const blocks=html.split(/<script(?: id="vendor")?>/).slice(1).map(s=>s.split('</script>')[0]);
assert.equal(blocks.length,2);
const scope={atob,TextDecoder,TextEncoder,Uint8Array};
runInNewContext(blocks[0],scope);
const init=blocks[1].slice(0,blocks[1].indexOf('const $='));
const {geo,localPhase,weather,climateAt,clearAt,dayCloudAt,dayBytes,daysAt}=runInNewContext(init+';({geo,localPhase,weather,climateAt,clearAt,dayCloudAt,dayBytes,daysAt})',scope);
const hash=x=>createHash('sha256').update(x).digest('hex');
assert.equal(hash(JSON.stringify(geo)),hash(read('atlas.json')));
assert.equal(hash(weather),hash(read('climate.bin')));
assert.equal(hash(dayBytes),hash(read('clear-days.bin')));
assert.equal(geo.events.length,168);
assert.equal(geo.events[0].date,'2027-02-06');
assert.equal(geo.events.at(-1).date,'2100-09-04');
assert.equal(geo.labels.length,geo.world.objects.countries.geometries.length);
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
