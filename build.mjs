import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {deflateRawSync} from 'node:zlib';
import path from 'node:path';

const dir=path.dirname(fileURLToPath(import.meta.url));
const read=(file,enc='utf8')=>readFileSync(path.join(dir,file),enc);
const b64=file=>read(file,null).toString('base64');
const gz=data=>deflateRawSync(data,{level:9}).toString('base64');
const geo=JSON.parse(read('atlas.json'));
const weather=read('climate.bin',null);
const days=read('clear-days.bin',null);
if(days.length!==2*777600||geo.events.length!==168||weather.length!==5*777600)throw Error('Incomplete data');
for(let i=weather.length-1;i>0;i--)weather[i]-=weather[i-1];
const data=read('dataset.js')
  .replace('__ATLAS__',()=>gz(JSON.stringify(geo)))
  .replace('__DAYS__',()=>gz(days))
  .replace('__CLIMATE__',()=>gz(weather))
  .replace('__RELIEF__',()=>b64('relief.jpg'));
const borders=read('borders.js').replace('/*ADMIN_LINES*/',()=>read('admin-lines.json').trim());
const map=read('map.js')
  .replace('/*BORDERS*/',()=>borders)
  .replace('/*LOOKUP*/',()=>read('lookup.js'))
  .replace('/*FAST*/',()=>read('fast.js'))
  .replace('/*DETAIL*/',()=>read('detail.js'));
const html=read('shell.html')
  .replace('/*STYLE*/',()=>read('fonts.css')+read('ui.css'))
  .replace('/*DATA*/',()=>data+'\n'+read('local.js'))
  .replace('/*APP*/',()=>map+'\n'+read('ui.js'))
  .replace('/*LIBS*/',()=>read('vendor.js'))
  .replace('</body>',()=>'<!--\n'+read('LICENSES.txt')+'\n-->\n</body>');
writeFileSync(path.join(dir,'index.html'),html);
console.log(geo.events.length+' eclipses · '+Buffer.byteLength(html)+' bytes');
