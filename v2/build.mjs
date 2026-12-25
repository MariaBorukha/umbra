import {readFileSync,writeFileSync} from 'node:fs';
import {deflateRawSync,inflateRawSync} from 'node:zlib';
const read=(file,enc='utf8')=>readFileSync(new URL(file,import.meta.url),enc);
const b64=file=>read(file,null).toString('base64');
const gz=data=>deflateRawSync(data,{level:9}).toString('base64');
const geo=JSON.parse(read('../atlas.json'));
const weather=read('../climate.bin',null),dayData=read('../clear-days.bin',null),dataNoon=inflateRawSync(read('noon.deflate',null));
if(dayData.length!==2*777600||dataNoon.length!==4*777600||geo.events.length!==168||weather.length!==5*777600)throw Error('Incomplete data');
for(let i=weather.length-1;i>0;i--)weather[i]-=weather[i-1];
const packed=read('dataset.js')
  .replace('__ATLAS__',()=>gz(JSON.stringify(geo)))
  .replace('__DAYS__',()=>gz(dayData))
  .replace('__CLIMATE__',()=>gz(weather))
  .replace('__RELIEF__',()=>b64('../relief.jpg'));
const extras=['safety','fares'].map(name=>'const '+name+"=JSON.parse(new TextDecoder().decode(unpack('"+gz(read(name+'.json',null))+"')));").join('\n');
const noon="const noonBytes=unpack('"+b64('noon.deflate')+"');";
const noonView="if(noonBytes.byteLength!==3110400)throw Error('Missing noon observations');const noon=new DataView(noonBytes.buffer,noonBytes.byteOffset,noonBytes.byteLength);";
const detail=read('../detail.js').replace("JSON.parse(new TextDecoder().decode(fflate.inflateSync(decode(raw))))","JSON.parse(raw[0]==='{'?raw:new TextDecoder().decode(fflate.inflateSync(decode(raw))))");
const borders=read('../borders.js').replace('/*ADMIN_LINES*/',()=>read('../admin-lines.json').trim());
const map=read('map.js')
  .replace('/*BORDERS*/',()=>borders)
  .replace('/*LOOKUP*/',()=>read('../lookup.js'))
  .replace('/*FAST*/',()=>read('../fast.js'))
  .replace('/*DETAIL*/',()=>detail)
  .replace('/*CLOUD*/',()=>read('cloud.js'));
const ui=read('ui.js').replace('/*CARDS*/',()=>read('cards.js'));
const loader=read('load.js')
  .replaceAll('__SIZE_ATLAS__',String(Buffer.byteLength(read('../atlas.json'))))
  .replaceAll('__SIZE_NOON__',String(read('noon.deflate',null).length));
const online=read('dataset.js')
  .replace(/const atlasPayload=.*?const ncells=/s,()=>loader+'\nconst ncells=')
  .replace("const dayBytes=unpack('__DAYS__');",'');
for(const web of [false,true]){
 const html=read('shell.html')
   .replace('/*STYLE*/',()=>read('../fonts.css')+read('ui.css'))
   .replace('/*DATA*/',()=>[web?'(async()=>{':'',web?online:packed,extras,web?'':noon,noonView,read('local.js')].join('\n'))
   .replace('/*APP*/',()=>map+'\n'+ui+(web?"\ndocument.getElementById('loader').remove();})().catch(err=>{console.error(err);document.getElementById('loader').textContent='Не удалось загрузить карту. Проверьте соединение и обновите страницу.'});":''))
   .replace('<body>',()=>web?'<body><div id="loader" role="status"><b class="disk T"></b><span>Загружаем атлас…</span></div>':'<body>')
   .replace('/*LIBS*/',()=>read('../vendor.js'))
   .replace('</body>',()=>'<!--\n'+read('../LICENSES.txt')+'\n-->\n</body>');
 const f=web?'index.html':(process.argv[2]||'umbra-v2.html');
 writeFileSync(new URL(f,import.meta.url),html);
 console.log(f,Buffer.byteLength(html)+' bytes')
}
