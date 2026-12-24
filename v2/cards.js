const setText=(el,v)=>{if(el.textContent!==String(v))el.textContent=v};
const stamp=p=>!p?.time?'—':p.time+(p.dayOffset>0?' +1':p.dayOffset<0?' −1':'');
const percent=n=>n>0&&n<.5?'<1%':n<100&&n>99.5?'>99%':Math.round(n)+'%';
const riskNames=['Нет оценки','Обычные меры','Повышенная осторожность','Пересмотрите поездку','Воздержитесь от поездки'];
const money=new Intl.NumberFormat('ru-RU');
const pointKey=p=>Number.isInteger(p.j)?'city'+p.j:[p.x.toFixed(4),p.y.toFixed(4)].join(',');
const keyFor=p=>eventInfo.date+'@'+pointKey(p);
const saveKey='umbra.v2.saved';
let favorites=[],persistent=true;
try{
 const stored=JSON.parse(localStorage.getItem(saveKey)||'[]');
 if(Array.isArray(stored))for(const r of stored){
    if(!r||!events.some(e=>e.date===r.date))continue;
    if(Number.isInteger(r.j)&&cities[r.j])favorites.push({date:r.date,j:r.j});
    else if(Number.isFinite(r.x)&&Math.abs(r.x)<=180&&Number.isFinite(r.y)&&Math.abs(r.y)<=90)
       favorites.push({date:r.date,x:r.x,y:r.y,feature:['duration','peak'].includes(r.feature)?r.feature:null})
 }
}catch{persistent=false}
function fromSaved(r){
 if(r.j!=null)return cityPoint(r.j);
 return {x:r.x,y:r.y,i:findCountry(r.x,r.y),feature:r.feature,name:r.feature==='duration'?'Максимум длительности':r.feature==='peak'?'Максимум затмения':''}
}
const favoriteKey=r=>r.date+'@'+pointKey(r);
let favKeys=new Set(favorites.map(favoriteKey));
function syncSaved(){
 favKeys=new Set(favorites.map(favoriteKey));
 const badge=$('saved').querySelector('b');
 badge.hidden=!favorites.length;setText(badge,favorites.length);
 for(const card of cards)card.sync();
 if(!persistent)setText($('storeNote'),'Хранилище недоступно. Избранное сохранится до закрытия страницы.')
}
function save(){
 try{localStorage.setItem(saveKey,JSON.stringify(favorites))}catch{persistent=false}
 syncSaved()
}
function favorite(p){
 const key=keyFor(p);
 if(favKeys.has(key))favorites=favorites.filter(r=>favoriteKey(r)!==key);
 else favorites.unshift({date:eventInfo.date,j:p.j,x:p.x,y:p.y,feature:p.feature});
 save()
}
function favoriteList(){
 const box=$('favoritesList');box.replaceChildren();
 if(!favorites.length){
   const el=document.createElement('p');el.textContent='Нажмите сердечко в карточке, чтобы сохранить место и дату затмения.';box.append(el)
 }
 for(const r of favorites){
    const row=document.createElement('div'),jump=document.createElement('button'),remove=document.createElement('button');
    const p=fromSaved(r),label=codeName(p.code??countryInfo(p.i)[0]),name=p.name||label;
    const [y,m,d]=r.date.split('-').map(Number);
    jump.innerHTML='<span><strong></strong><small></small></span>'+icon('next');
    setText(jump.querySelector('strong'),name);
    setText(jump.querySelector('small'),(p.name?label:coord(p.y,true)+' '+coord(p.x,false))+' · '+d+' '+months[m-1]+' '+y);
    jump.onclick=()=>{
       $('favorites').close();
       if(eventInfo.date!==r.date){
         $('filter').value='all';renderRail();choose(events.findIndex(e=>e.date===r.date));reveal(true)
       }
       choosePlace(p)
    };
    remove.innerHTML=icon('heart');remove.setAttribute('aria-label','Удалить из избранного · '+name);
    remove.onclick=()=>{favorites=favorites.filter(v=>v!==r);save();favoriteList()};
    row.append(jump,remove);box.append(row)
 }
}
$('saved').onclick=$('useSaved').onclick=()=>{favoriteList();$('favorites').showModal()};
$('closeSaved').onclick=()=>$('favorites').close();
$('favorites').onclick=e=>{if(e.target===$('favorites')){
 const r=e.target.getBoundingClientRect();
 if(e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom)e.target.close()
}};
function infoSection(id){
 if(!info.open)info.showModal();
 info.querySelector('.text').scrollTop=$(id).offsetTop-80
}
function showFare(root,j){
 const c=cities[j];root.hidden=!c||!c[4];if(root.hidden)return;
 const [iata,km]=c[6]?[c[6],c[7]]:(fares.near[j]||[]);
 const route=fares.routes[iata]||iata,valid=/^[A-Z]{3}$/.test(route||'')&&route!=='MOW';
 const sample=valid&&fares.samples[route],price=sample&&fares.prices[route];
 const fare=root.querySelector('.fare'),link=root.querySelector('.tickets');
 const airport=root.querySelector('.airport');
 setText(airport,iata?iata+' · '+km+' км':'');
 root.querySelector('.flightTop strong').textContent='Из Москвы';
 airport.title='До аэропорта по прямой. Он может находиться за границей';
 fare.classList.toggle('unknown',!price);
 setText(fare,price?money.format(price)+' ₽':'Средняя цена перелёта неизвестна');
 setText(root.querySelector('.fareNote'),price?'Средняя по '+sample.length+' вариантам · 24.12.26':'');
 link.hidden=!valid;
 if(valid){link.href='https://www.aviasales.ru/routes/mow/'+route.toLowerCase();link.innerHTML='Туда и обратно · 1 пассажир '+icon('link')}
}
function renderSafety(root,p,code,full){
 const group=root.querySelector('.advice');
 group.hidden=!code;if(!code)return;
 const row=safety.countries[code],risk=row?.[0]||0;
 group.dataset.level=String(risk);
 setText(group.querySelector('.level'),risk?risk+'/4':'—');
 setText(group.querySelector('.caution'),riskNames[risk]);
 const link=group.querySelector('.source');
 link.hidden=!row;
 if(row){
   link.href=row[1];link.title=(row[3]==='US'?'Госдепартамент США':'SafeTravel Новой Зеландии')+' · '+row[2];
   setText(link,'Источник ↗')
 }
 const local=group.querySelector('.localRisk');local.hidden=!cities[p.j]?.[4];
 if(!local.hidden){
   const n=safety.near[p.j]??0;
   setText(local,'Случаи насилия в 25 км · '+n);
   local.classList.toggle('warning',n>0);
   local.title='Случаи организованного насилия с погибшими, январь–ноябрь 2026 года. Источник UCDP'
 }
}
function makeCard(root,full,side=false){
 root.append($('objectCard').content.cloneNode(true));
 const get=s=>root.querySelector(s),title=get('.country'),coords=get('.coords'),flagEl=get('.flag');
 const close=get('.dismiss'),action=get('.action'),heart=get('.heart');
 let point,lastKey='';
 close.hidden=!full;close.onclick=()=>closeCard(side);
 heart.onclick=()=>favorite(point);
 get('.security').onclick=()=>infoSection('safetySection');
 get('.weatherInfo').onclick=get('.coefficient').onclick=()=>infoSection('cloudSection');
 const phase=get('.phase'),disk=get('.disk'),type=get('.localType'),time=get('.localTime');
 const contacts=get('.contacts'),start=get('.start'),end=get('.end'),altitude=get('.altitude');
 const sky=get('.sky h3'),total=get('.total'),visa=get('.visa');
 const sync=()=>{
   if(!point)return;
   const added=favKeys.has(keyFor(point));
   heart.setAttribute('aria-pressed',String(added));
   heart.title=added?'Удалить из избранного':'Добавить в избранное';
   heart.setAttribute('aria-label',heart.title)
 };
 const chart=id=>{
    const ring=get('.'+id+'Ring'),label=ring.querySelector('strong');
    return (v,share=v)=>{
       ring.style.setProperty('--share',share??0);
       setText(label,v===null?'—':pretty(v)+(id==='sun'?'%':''))
    }
 };
 const sun=chart('sun'),days=chart('day');
 get('.readings').title='Средние за месяц по данным NASA POWER за 2001–2020 годы';
 get('.readings').innerHTML=[['temp','Температура','°C'],['drop','Влажность','%'],['wind','Ветер','м/с']].map(([id,t,u])=>'<div><div class="metric">'+icon(id)+t+'</div><div class="value"><span></span><small> '+u+'</small></div></div>').join('');
 const [temp,humidity,wind]=root.querySelectorAll('.value span');
 action.onclick=()=>{
   if(!full)selectPlace(point);
   else if(!comparing)startCompare();
   else if(side){other=null;refreshCards()}
   else closeCard(true)
 };
 function draw(p){
   point=p;sync();
   const e=eventInfo,month=Number(e.date.slice(5,7)),{x,y,i,name}=p,code=p.code??countryInfo(i)[0];
   const label=codeName(code);
   setText(flagEl,flag(code));flagEl.hidden=!flagEl.textContent;
   setText(title,name||label);title.classList.toggle('long',title.textContent.length>15);title.title=title.textContent;
   const desc=(name?label+' · ':'')+coord(y,true)+'  '+coord(x,false);
   setText(coords,desc);coords.title=desc;
   setText(visa,!code?'Вне границ стран':visas[code]||'Уточните правила въезда');
   visa.parentElement.title='Для граждан России с обычным загранпаспортом';
   renderSafety(root,p,code,full);
   if(full)showFare(get('.flight'),p.j);
   const buttonText=!full?'Подробнее':side?'Заменить место':comparing?'Выйти из сравнения':'Сравнить';
   if(action.dataset.action!==buttonText){
     action.dataset.action=buttonText;action.innerHTML=full?icon('compare')+buttonText:buttonText+icon('arrow')
   }
   const local=localPhase(e.date,x,y,full),k=local.phase;
   if(p.feature==='peak'){
      local.time=e.time;local.dayOffset=0;
      if(e.duration!=null)local.duration=e.duration
   }else if(p.feature==='duration'&&e.longest){
      local.time=e.longest.time;local.dayOffset=e.longest.dayOffset;local.duration=e.longest.duration
   }
   if(!disk.classList.contains(k))disk.className='disk '+k;
   if(k==='P'||k==='A'){
      disk.style.setProperty('--moon-x',50*(1+local.xZenith-local.radiusRatio)+'%');
      disk.style.setProperty('--moon-y',50*(1+local.yZenith-local.radiusRatio)+'%');
      disk.style.setProperty('--moon-d',100*local.radiusRatio+'%')
   }
   phase.classList.toggle('night',k==='N');
   setText(type,k==='N'?'Затмение не видно':k==='P'?'Частная фаза':k==='T'?'Полная фаза':'Кольцеобразная фаза');
   const span=k==='P'?pretty(+(local.magnitude*100).toFixed(1))+'% диаметра':local.duration?dur(local.duration):'< 1 с';
   disk.title=k==='P'?'В максимуме закрыто '+span+'. Зенит сверху':type.textContent;
   disk.setAttribute('aria-label',disk.title);
   setText(time,k==='N'?'В этой точке Земли':stamp(local)+' UTC · '+span);
   time.classList.toggle('long',time.textContent.length>25);
   if(full){
     contacts.hidden=k==='N';
     if(k!=='N'){
       setText(start,stamp(local.start));setText(end,stamp(local.end));setText(altitude,local.altitude+'°');
       contacts.title='Начало и конец видимого затмения в UTC. Высота Солнца в максимуме'
     }
   }
   const key=cell(x,y,month);
   if(lastKey===key)return;
   lastKey=key;
   setText(sky,'Небо в '+inMonth[month-1]);
   const data=climateAt(x,y,month),c=cloudAt(x,y,month),n=daysAt(x,y,month);
   const value=get('.cloudNumber');
   setText(value,c?percent(c.value):'—');
   value.style.color=c?['#78eed1','#70daf0','#a4baff','#d8a2ff','#ff8ebc'][Math.round(c.value*4/100)]:'#a1aec1';
   setText(get('.cloudText small'),c?'≥10% неба · '+c.count+' из '+c.total+' дн.':'Мало наблюдений');
   const mean=dayCloudAt(x,y,month),length=[31,28.25,31,30,31,30,31,31,30,31,30,31][month-1];
   sun(mean===null?null:100-mean);
   days(n!==null?Math.round(n*10)/10:null,n!==null?100*n/length:0);
   setText(total,n===null?'нет данных':month===2?'из 28–29':'из '+length);
   setText(temp,(data.temp>0?'+':'')+pretty(data.temp));setText(humidity,data.humidity);setText(wind,pretty(data.wind))
 }
 return {draw,sync}
}
const cards=[makeCard($('card'),false),makeCard($('selection'),true),makeCard($('second'),true,true)];
syncSaved();
function refreshCards(){
 const switchLayout=$('stage').classList.contains('sbs')!==comparing;
 $('stage').classList.toggle('sbs',comparing);
 $('card').hidden=!!picked;
 $('selection').hidden=!picked;
 $('second').hidden=!other;
 $('chooseSecond').hidden=!(comparing&&!other);
 if(picked)cards[1].draw(picked);else cards[0].draw(spot);
 if(other)cards[2].draw(other);
 if(comparing&&!other){
   const el=$('suggestions');el.replaceChildren();
   for(const j of eventInfo.places.filter(j=>j!==picked.j)){
     const b=document.createElement('button');b.textContent=flag(cities[j][1])+'  '+cities[j][0];
     b.insertAdjacentHTML('beforeend',icon('next'));
     b.onclick=()=>choosePlace(cityPoint(j));el.appendChild(b)
   }
 }
 highlightPlaces();
 if(switchLayout)resize();else overlay()
}
function startCompare(){
 if(!picked)return;
 comparing=true;other=null;refreshCards()
}
function closeCard(side){
 if(!side)picked=other;
 other=null;comparing=false;
 spot=picked||home;
 refreshCards()
}
$('chooseSecond').querySelector('.dismiss').onclick=()=>closeCard(true);
$('chooseSecond').querySelector('.searchSecond').onclick=()=>{$('query').focus()};
function selectPlace(p){
 if(comparing){
   if(pointKey(p)===pointKey(picked))return;
   other=p
 }else picked=p;
 spot=p;
 refreshCards();
 $('deck').scrollTop=0
}
function highlightPlaces(){
 for(const b of $('sights').children)b.classList.toggle('active',+b.dataset.id===(picked||spot)?.j||+b.dataset.id===other?.j)
}
function show(p){
 if(spot===p)return;
 spot=p;
 if(!picked){cards[0].draw(p);highlightPlaces()}
 overlay()
}
$('heat').onclick=()=>{
 heatEnabled=!heatEnabled;
 $('heat').setAttribute('aria-pressed',String(heatEnabled));$('heatLegend').hidden=!heatEnabled;
 paint(false)
};
$('heatLegend').onclick=()=>infoSection('cloudSection');
