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
 selectPlace(p);
 if(comparing&&picked&&other){
   const arc=d3.geoInterpolate([picked.x,picked.y],[other.x,other.y]);
   const [x,y]=arc(.5);
   fly(x,y,clamp(.71/Math.sin(arc.distance/2),.75,Math.max(4,z)))
 }else fly(p.x,p.y,z);
 if(mobile())$('stage').scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'})
}
/*CARDS*/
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
 const sortBy=o=>sorting==='cloud'?-(o.cloud??Infinity):sorting==='duration'?o.duration:cities[o.j][4];
 part.sort((a,b)=>sortBy(b)-sortBy(a));
 $('placeIntro').textContent=(eventInfo.core.length?'В центральной полосе':'Примеры видимости частной фазы')+' · '+part.length;
 const list=$('listing');list.replaceChildren();list.scrollTop=0;
 const frag=document.createDocumentFragment();
 for(const o of part){
    let c=cities[o.j],b=document.createElement('button');
    b.innerHTML='<span><span></span><small></small></span><span><span></span><small></small></span><span><b></b><small>в полдень</small></span>';
    let [lead,mid,end]=b.children;
    lead.firstChild.textContent=c[0];lead.lastChild.textContent=codeName(c[1])+(c[6]?' · ✈ '+c[6]+' '+c[7]+' км':'');
    mid.firstChild.textContent=o.duration?dur(o.duration):o.phase==='P'?pretty(+(o.magnitude*100).toFixed(1))+'%':'< 1 с';
    mid.lastChild.textContent=o.time+' UTC'+(o.dayOffset===1?' +1':o.dayOffset===-1?' −1':'');end.firstChild.textContent=o.cloud==null?'—':percent(o.cloud);
    b.onclick=()=>{$('locations').close();choosePlace(cityPoint(o.j),4)};
    frag.appendChild(b)
 }
 if(!part.length){let p=document.createElement('p');p.textContent='В этой выборке нет мест с аэропортом в пределах 60 км.';frag.appendChild(p)}
 list.appendChild(frag)
}
const routePlaces=e=>e.core.length?e.core:[...new Set([...e.places,...e.near])];
$('placesButton').onclick=()=>{
 const e=eventInfo;placeRows=routePlaces(e).map(j=>{
    let [,code,x,y]=cities[j],p=localPhase(e.date,x,y);
    return {j,...p,cloud:cloudAt(x,y,+e.date.slice(5,7))?.value}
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
 const changed=i!==selected;selected=i;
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
 $('placeCount').textContent=routePlaces(e).length;
 $('heatLegend').querySelector('small').textContent='Полдень в '+inMonth[m-1];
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
 if(changed){
   const fixed=p=>p?.feature?{x:p.x,y:p.y,i:p.i,name:''}:p;
   picked=fixed(picked);other=fixed(other)
 }
 spot=home;refreshCards();initialView(first);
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
     let p={x,y,i,name:''};
     if(findCountry(x,y)!==i){
        const near=cities.find(c=>c[1]===code&&findCountry(c[2],c[3])===i);
        if(near){p.x=near[2];p.y=near[3]}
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
document.addEventListener('keydown',e=>{if(e.key==='/'&&!info.open&&!$('locations').open&&!$('favorites').open&&document.activeElement!==q){e.preventDefault();q.focus()}});
renderRail();choose(1,true);resize();if(atlas)setupTerrain(atlas);else loadTerrain();
window.addEventListener('resize',()=>{resize();reveal(true)});
document.fonts.ready.then(()=>{resize();reveal(true)});
