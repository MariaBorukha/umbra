const types={T:'Полное',A:'Кольцеобразное',P:'Частное',H:'Гибридное',N:'Не видно'};
const months='января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
const inMonth='январе феврале марте апреле мае июне июле августе сентябре октябре ноябре декабре'.split(' ');
const shortMonths='янв фев мар апр мая июн июл авг сен окт ноя дек'.split(' ');
const icon=s=>'<svg aria-hidden="true"><use href="#i-'+s+'"/></svg>';
const flag=code=>code&&(!code.startsWith('X')||code==='XK')?Array.from(code).map(a=>String.fromCodePoint(127397+a.charCodeAt(0))).join(''):'';
const pretty=n=>String(n).replace('.',',');
const dur=s=>s>=60?Math.floor(s/60)+' мин '+s%60+' с':s+' с';
const coord=(n,t)=>Math.abs(n).toFixed(2)+'°'+(t?n>=0?'N':'S':n>=0?'E':'W');
const regionNames=new Intl.DisplayNames('ru',{type:'region'});
function codeName(code){return code?(labels[byCode[code]]?.[1]||regionNames.of(code)):'Открытая вода'}
function cityPoint(j){
 const [name,code,x,y]=cities[j];
 return {name,x,y,i:byCode[code]??findCountry(x,y),j,code}
}
function choosePlace(p,z=3.1){
 selectPlace(p);fly(p.x,p.y,z);
 if(mobile())$('stage').scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'})
}
function conditions(x,y,m,phase){
 const data=climateAt(x,y,m),clear=clearAt(x,y,m),cloud=dayCloudAt(x,y,m);
 const part=(n,start,end,d)=>clamp(1-Math.max(0,start-n,n-end)/d,0,1);
 const score=phase==='N'||clear===null||cloud===null?null:Math.round(
    .40*(100-cloud)+.20*clear+20*part(data.temp,12,26,18)+15*part(data.wind,0,3,10)+5*part(data.humidity,30,70,30));
 return {data,clear,cloud,score}
}
const setText=(el,v)=>{if(el.textContent!==String(v))el.textContent=v};
const stamp=p=>!p?.time?'—':p.time+(p.dayOffset>0?' +1':p.dayOffset<0?' −1':'');
function makeCard(root,full){
 root.append($('objectCard').content.cloneNode(true));
 const get=s=>root.querySelector(s),mode=get('.mode span'),title=get('.country'),coords=get('.coords'),flagEl=get('.flag');
 const close=get('.dismiss');close.hidden=!full;
 close.onclick=()=>{
   picked=null;root.hidden=true;$('stage').classList.remove('hasSelection');
   document.querySelector('.app').classList.remove('comparing');
   if(spot!==home)show(home);else overlay()
 };
 const phase=get('.phase'),disk=get('.disk'),type=get('.localType'),time=get('.localTime');
 const contacts=get('.contacts'),start=get('.start'),end=get('.end'),altitude=get('.altitude');
 const scoreBtn=get('.score'),scoreText=get('.scoreText'),caption=get('.score small');
 const sky=get('.sky h3'),total=get('.total'),visa=get('.visa'),air=get('.airport');
 const chart=id=>{
    const ring=get('.'+id+'Ring'),label=ring.querySelector('strong');
    return (v,share=v)=>{
       ring.style.setProperty('--share',share??0);
       setText(label,v===null?'—':pretty(v)+(id==='sun'?'%':''));
       if(id==='score')ring.classList.toggle('scored',v!==null)
    }
 };
 const rating=chart('score'),sun=chart('sun'),days=chart('day');
 get('.readings').innerHTML=[['temp','Температура','°C'],['drop','Влажность','%'],['wind','Ветер','м/с']].map(([id,t,u])=>'<div><div class="metric">'+icon(id)+t+'</div><div class="value"><span></span><small> '+u+'</small></div></div>').join('');
 const [temp,humidity,wind]=root.querySelectorAll('.value span');
 scoreBtn.onclick=()=>{info.showModal();info.querySelector('.text').scrollTop=$('scoreSection').offsetTop-80};
 get('.weatherInfo').onclick=()=>dataInfo(true);
 let lastKey='';
 return p=>{
   const e=eventInfo,month=Number(e.date.slice(5,7)),{x,y,i,name}=p,code=p.code??countryInfo(i)[0];
   const label=codeName(code),c=cities[p.j];
   setText(mode,full?'Выбрано':p===home?'Наведите на карту':'Под курсором');
   setText(flagEl,flag(code));flagEl.hidden=!flagEl.textContent;
   setText(title,name||label);title.classList.toggle('long',title.textContent.length>15);
   const desc=(name?label+' · ':'')+coord(y,true)+'  '+coord(x,false);
   setText(coords,desc);coords.title=desc;
   air.hidden=!c?.[6];
   if(c?.[6])setText(air.lastElementChild,c[6]+' · '+c[7]+' км до аэропорта');
   setText(visa,!code?'Вне границ стран':visas[code]||'Уточните правила въезда');
   const local=localPhase(e.date,x,y,full),k=local.phase;
   if(p.feature==='peak'){
      local.time=e.time;local.dayOffset=0;
      if(e.duration!=null)local.duration=e.duration;
      if(e.type==='P')local.magnitude=e.magnitude
   }else if(p.feature==='duration'&&e.longest){
      local.time=e.longest.time;local.dayOffset=e.longest.dayOffset;local.duration=e.longest.duration
   }
   if(!disk.classList.contains(k))disk.className='disk '+k;
   phase.classList.toggle('night',k==='N');
   setText(type,k==='N'?'Затмение не видно':k==='P'?'Частная фаза':k==='T'?'Полная фаза':'Кольцеобразная фаза');
   const span=k==='P'?pretty(+(local.magnitude*100).toFixed(1))+'% диаметра':local.duration?dur(local.duration):'< 1 с';
   setText(time,k==='N'?'В этой точке Земли':stamp(local)+' UTC · '+span);
   time.classList.toggle('long',time.textContent.length>25);
   if(full){
     contacts.hidden=k==='N';
     if(k!=='N'){
       setText(start,stamp(local.start));setText(end,stamp(local.end));setText(altitude,local.altitude+'°');
       contacts.title='Начало и конец видимого затмения в UTC. Высота Солнца в максимуме'
     }
   }
   const key=cell(x,y,month)+'|'+(k==='N');
   if(lastKey===key)return;
   lastKey=key;
   setText(sky,'Облачность в '+inMonth[month-1]);
   const {data,cloud,score}=conditions(x,y,month,k);
   scoreBtn.style.setProperty('--tone',score===null?'#aab6cb':score>=75?'#82e2c5':score>=55?'#ffcd85':'#ffa68d');
   setText(scoreText,score===null?k==='N'?'Вне видимости':'Нет данных':score>=75?'Комфортно':score>=55?'Приемлемо':'Сложные условия');
   setText(caption,score===null?'Без оценки':'Условия наблюдения');
   rating(score);sun(cloud===null?null:100-cloud);
   const n=daysAt(x,y,month),length=[31,28.25,31,30,31,30,31,31,30,31,30,31][month-1];
   days(n===null?null:Math.round(n*10)/10,n===null?0:100*n/length);
   setText(total,n===null?'нет данных':month===2?'из 28–29':'из '+length);
   setText(temp,(data.temp>0?'+':'')+pretty(data.temp));setText(humidity,data.humidity);setText(wind,pretty(data.wind))
 }
}
const preview=makeCard($('card'),false),describe=makeCard($('selection'),true);
function selectPlace(p){
 picked=p;describe(p);$('selection').hidden=false;$('selection').scrollTop=0;
 $('stage').classList.add('hasSelection');document.querySelector('.app').classList.add('comparing');
 overlay()
}
function show(p){
 if(spot===p)return;
 spot=p;preview(p);
 for(const b of $('sights').children)b.classList.toggle('active',+b.dataset.id===p.j);
 overlay()
}
const rail=$('rail');
$('durationKey').onclick=()=>{
 const gd=eventInfo.longest;if(!gd)return;
 const [x,y]=gd.point;
 choosePlace({x,y,i:findCountry(x,y),name:'Максимум длительности',feature:'duration'},10)
};
let placeRows=[];
function fillPlaces(){
 const part=placeRows.filter(o=>!$('airOnly').checked||cities[o.j][6]);
 const sorting=$('placeOrder').value;
 const sortBy=o=>sorting==='score'?o.score??-1:sorting==='duration'?o.duration:cities[o.j][4];
 part.sort((a,b)=>sortBy(b)-sortBy(a));
 $('placeIntro').textContent=(eventInfo.core.length?'В центральной полосе':'Примеры видимости частной фазы')+' · '+part.length;
 const list=$('listing');list.replaceChildren();list.scrollTop=0;
 const frag=document.createDocumentFragment();
 for(const o of part){
    let c=cities[o.j],b=document.createElement('button');
    b.innerHTML='<span><span></span><small></small></span><span><span></span><small></small></span><span><b></b><small>из 100</small></span>';
    let [lead,mid,end]=b.children;
    lead.firstChild.textContent=c[0];lead.lastChild.textContent=codeName(c[1])+(c[6]?' · ✈ '+c[6]+' '+c[7]+' км':'');
    mid.firstChild.textContent=o.duration?dur(o.duration):o.phase==='P'?pretty(+(o.magnitude*100).toFixed(1))+'%':'< 1 с';
    mid.lastChild.textContent=o.time+' UTC'+(o.dayOffset===1?' +1':o.dayOffset===-1?' −1':'');end.firstChild.textContent=o.score??'—';
    b.onclick=()=>{$('locations').close();choosePlace(cityPoint(o.j),4)};
    frag.appendChild(b)
 }
 if(!part.length){let p=document.createElement('p');p.textContent='В этой выборке нет мест с аэропортом в пределах 60 км.';frag.appendChild(p)}
 list.appendChild(frag)
}
const routePlaces=e=>e.core.length?e.core:[...new Set([...e.places,...e.near])];
$('allPlaces').onclick=$('placesButton').onclick=()=>{
 const e=eventInfo;placeRows=routePlaces(e).map(j=>{
    let [,code,x,y]=cities[j],p=localPhase(e.date,x,y);
    return {j,...p,score:conditions(x,y,+e.date.slice(5,7),p.phase).score}
 }).filter(p=>p.phase!=='N');
 $('placeOrder').lastElementChild.disabled=!e.core.length;
 $('placeOrder').value='size';$('airOnly').checked=false;fillPlaces();$('locations').showModal()
};
$('closePlaces').onclick=()=>$('locations').close();
$('airOnly').onchange=$('placeOrder').onchange=fillPlaces;
$('locations').addEventListener('click',e=>{if(e.target===$('locations')&&e.target!==document.elementFromPoint(e.clientX,e.clientY)?.closest('button')){let r=e.target.getBoundingClientRect();if(e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom)e.target.close()}});
$('peakKey').onclick=()=>{let [x,y]=eventInfo.peak;choosePlace({x,y,i:findCountry(x,y),name:'Максимум затмения',feature:'peak'},6)};
function itemStats(id,label,v){return '<div class="stat">'+icon(id)+'<span>'+label+'</span><b>'+v+'</b></div>'}
function choose(i,first=false){
 selected=i;
 const e=eventInfo=events[i],[year,m,d]=e.date.split('-').map(Number);
 $('eventDate').innerHTML=d+' '+months[m-1]+'<span>'+year+'</span>';
 $('eventDate').classList.toggle('wide',(d+' '+months[m-1]).length>9);
 $('typeIcon').className='disk '+e.type;
 $('eventType').textContent=types[e.type]+' затмение';
 $('eventStats').innerHTML=itemStats('clock','Максимум',e.time+' UTC')+(e.duration?itemStats('duration','Длительность',dur(e.duration))+itemStats('width','Ширина полосы',e.width+' км'):e.type==='P'?itemStats('width','Закрыто',pretty(+(e.magnitude*100).toFixed(1))+'% диаметра'):itemStats('width','Полоса','Без осевой линии'));
 $('bandKey').hidden=!e.band.length;
 $('bandText').textContent=e.type==='A'?'Кольцеобразная фаза':e.type==='H'?'Центральная фаза':'Полная фаза';
 $('more').href=$('timeLink').href=e.url;$('nasaLink').href=e.nasa;
 $('sights').replaceChildren();
 $('year').value=String(year);
 $('count').textContent=$('placeCount').textContent=routePlaces(e).length;
 $('currentDate').textContent=d+' '+months[m-1]+' '+year;
 $('sightsTitle').textContent=e.places.every(i=>cities[i][4]>0&&cities[i][1]!=='AQ')?'Где смотреть':'Точки наблюдения';
 $('durationKey').hidden=!e.longest;
 $('peakKey').title='Наибольшая фаза · '+e.time+' UTC';
 if(e.longest)$('durationKey').title='Максимальная длительность · '+dur(e.longest.duration);
 prepareMarkers(e);
 for(const j of e.places){
    const c=cities[j],b=document.createElement('button'),p=cityPoint(j);
    b.dataset.id=j;b.title=c[0]+' · '+countryInfo(p.i)[1];
    b.innerHTML='<span class="flag"></span><span class="place"></span><small></small>'+icon('next');
    b.firstElementChild.textContent=flag(c[1]);b.children[1].textContent=c[0];b.children[2].textContent=c[6]||codeName(c[1]);if(c[6])b.children[2].insertAdjacentHTML('afterbegin',icon('plane'));
    b.onclick=()=>choosePlace(p);$('sights').appendChild(b)
 }
 home=cityPoint(e.places[0]);
 if(picked&&!first){
   // A previous event's extremum now represents its fixed geographic point.
   if(picked.feature)picked={x:picked.x,y:picked.y,i:picked.i,name:''};
   describe(picked)
 }
 show(home);initialView(first);
 for(let b of rail.children)b.setAttribute('aria-pressed',String(+b.dataset.i===i));
 reveal(first);if(!first)updateArrows()
}
function reveal(now=false){
 let el=rail.querySelector('[aria-pressed=true]');if(!el)return;
 let a=el.getBoundingClientRect(),b=rail.getBoundingClientRect();
 if(a.left<b.left||a.right>b.right||mobile())rail.scrollTo({left:rail.scrollLeft+a.left-b.left-(b.width-a.width)/2,behavior:now||reduced?'instant':'smooth'})
}
function renderRail(){
 $('year').replaceChildren();
 rail.replaceChildren();
 const filter=$('filter').value;
 for(let [i,e] of events.entries()){
    if(filter!=='all'&&e.type!==filter)continue;
    const b=document.createElement('button'),[year,m,d]=e.date.split('-').map(Number);
    if($('year').lastElementChild?.value!==String(year))$('year').add(new Option(String(year),String(year)));
    b.className='event';b.dataset.i=i;b.setAttribute('aria-pressed',String(selected===i));
    b.innerHTML='<b class="disk '+e.type+'"></b><span><strong>'+d+' '+shortMonths[m-1]+' '+year+'</strong><small>'+types[e.type]+'</small></span>';
    b.onclick=()=>choose(i);
    rail.appendChild(b)
 }
 $('year').value=eventInfo.date.slice(0,4);sizeRail()
}
function sizeRail(){
 const w=rail.clientWidth,count=Math.max(1,Math.floor((w+12)/199));
 for(let b of rail.children)b.style.width=mobile()?'165px':(w+12)/count-12+'px';
 requestAnimationFrame(updateArrows)
}
function updateArrows(){
 $('prev').disabled=rail.scrollLeft<=2;$('next').disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2;
}
$('year').onchange=()=>{
 const year=$('year').value,el=Array.from(rail.children).find(b=>events[+b.dataset.i].date.startsWith(year));
 if(!el)return;choose(+el.dataset.i);reveal(true)
};
$('filter').onchange=()=>{
 renderRail();
 let el=rail.querySelector('[aria-pressed=true]');if(!el){const target=Array.from(rail.children).find(b=>+b.dataset.i>=selected)||rail.lastElementChild;choose(+target.dataset.i);reveal(true)}else reveal(true)
};
rail.onscroll=updateArrows;
for(let key of ['prev','next'])$(key).onclick=()=>rail.scrollBy({left:(key==='prev'?-1:1)*rail.clientWidth*.8,behavior:reduced?'instant':'smooth'});
rail.onwheel=e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&rail.scrollWidth>rail.clientWidth&&!mobile()){e.preventDefault();rail.scrollBy({left:Math.sign(e.deltaY)*(rail.firstChild.offsetWidth+12),behavior:'smooth'})}};
const info=$('info');
function dataInfo(weather=false){info.showModal();info.querySelector('.text').scrollTop=weather?$('weatherSection').offsetTop-80:0}
$('about').onclick=()=>dataInfo();
$('close').onclick=()=>info.close();
info.onclick=e=>{if(e.target===info&&!(e.clientX>info.offsetLeft&&e.clientX<info.offsetLeft+info.offsetWidth&&e.clientY>info.offsetTop&&e.clientY<info.offsetTop+info.offsetHeight))info.close()};
const q=$('query'),results=$('results'),normalize=s=>s.toLowerCase().replace(/ё/g,'е').trim();
let highlighted=-1;
const entries=labels.map(([code,n,x,y,,en],i)=>({code,n,en,x,y,i,city:false})).concat(cities.map(([n,code,x,y,,en],j)=>({code,n,en,x,y,j,city:true})));
for(const v of entries)v.key=normalize(v.n+' '+(v.en||'')+' '+(v.city?cities[v.j][6]||'':''));
function closeList(){results.hidden=true;q.setAttribute('aria-expanded','false');highlighted=-1}
function search(){
 let needle=normalize(q.value);
 let shown=needle?entries.filter(v=>v.key.includes(needle)).sort((a,b)=>rank(a)-rank(b)).slice(0,9):eventInfo.places.map(j=>entries[labels.length+j]);
 function rank(e){let words=[normalize(e.n),normalize(e.en||'')];return words.includes(needle)?0:words.some(x=>x.startsWith(needle))?1:2}
 results.replaceChildren();highlighted=-1;
 for(const entry of shown){
   let b=document.createElement('button');b.setAttribute('role','option');
   const {code,n,x,y,i,city,j}=entry;
   for(const text of [flag(code),n,city?codeName(code)+(cities[j][6]?' · '+cities[j][6]:''):'Страна']){
     let s=document.createElement('span');s.textContent=text;b.appendChild(s)
   }
   b.onclick=()=>{
     closeList();q.value='';q.blur();
     if(city){choosePlace(cityPoint(j),4);return}
     const favorite=eventInfo.places.map(cityPoint).find(p=>p.i===i);
     let p=favorite||{x,y,i,name:''};
     if(!favorite&&findCountry(x,y)!==i){
        let near=cities.findIndex(c=>c[1]===code&&findCountry(c[2],c[3])===i);
        if(near!==-1)p=cityPoint(near)
     }
     choosePlace(p,clamp(2800/Math.sqrt(labels[i][4]),1.2,5))
   };results.appendChild(b)
 }
 if(!shown.length)results.innerHTML='<p>Страна или город не найдены</p>';
 results.hidden=false;q.setAttribute('aria-expanded','true')
}
q.oninput=q.onfocus=search;
q.onkeydown=e=>{
 let items=[...results.querySelectorAll('button')];
 if(e.key==='Escape'){closeList();q.blur()}
 else if(e.key==='Enter'){e.preventDefault();items[Math.max(0,highlighted)]?.click()}
 else if(items.length&&['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault();highlighted=(highlighted+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
    items.forEach((b,j)=>b.classList.toggle('active',j===highlighted));items[highlighted].scrollIntoView({block:'nearest'})
 }
};
document.addEventListener('pointerdown',e=>{if(!$('searchBox').contains(e.target))closeList()});
document.addEventListener('focusin',e=>{if(!$('searchBox').contains(e.target))closeList()});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!info.open&&!$('locations').open&&document.activeElement!==q){e.preventDefault();q.focus()}});
renderRail();choose(1,true);resize();setupTerrain(atlas);
window.addEventListener('resize',()=>{resize();reveal(true)});
document.fonts.ready.then(()=>{resize();reveal(true)});
