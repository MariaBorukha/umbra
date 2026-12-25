// Keep country codes and the travel data in atlas.json independent of the map.
// The two differently styled boundaries are drawn once, above all terrain modes.
function nationalBorders(t,labels){
 const ru=labels.findIndex(l=>l[0]==='RU'),ua=labels.findIndex(l=>l[0]==='UA');
 return topojson.mesh(t,t.objects.countries,(a,b)=>{
   const i=a.properties.index,j=b.properties.index;
   return a!==b && !(i===ru&&j===ua || i===ua&&j===ru)
 })
}

function borderView(t,west){
 const ru=byCode.RU,ua=byCode.UA;
 const country=i=>t.objects.countries.geometries.find(g=>g.properties.index===i);
 const lines=coordinates=>({type:'MultiLineString',coordinates});
 const arc=id=>topojson.feature(t,{type:'LineString',arcs:[id]}).geometry.coordinates;
 const main=country(ua).arcs[0][0],russia=country(ru).arcs.flat(2);
 // Start at the northern end of the mainland border. The overview ring
 // starts at the Sea of Azov instead. Both datasets run clockwise.
 const start=main.findIndex(id=>russia.includes(~id)&&arc(id)[0][1]>50);
 const [eastId,azovId,crimeaId,blackId,...rest]=main.slice(start).concat(main.slice(0,start));
 const east=arc(eastId),azov=arc(azovId),crimea=arc(crimeaId),black=arc(blackId);
 // Snap the admin-1 endpoints to this scale's admin-0 border and shores.
 function split(points,[x,y]){
   let score=Infinity,index,join;
   for(let j=1;j<points.length;j++){
     const [a,b]=points[j-1],dx=points[j][0]-a,dy=points[j][1]-b;
     const f=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
     const u=a+f*dx,v=b+f*dy,d=(x-u)**2+(y-v)**2;
     if(d<score){score=d;index=j;join=[u,v]}
   }
   if(score>.05**2)throw Error('Boundary endpoint outside atlas coastline');
   const left=points.slice(0,index),right=points.slice(index);
   if(Math.hypot(left.at(-1)[0]-join[0],left.at(-1)[1]-join[1])<.0005)join=left.pop();
   else if(Math.hypot(right[0][0]-join[0],right[0][1]-join[1])<.0005)join=right.shift();
   return [[...left,join],[join,...right]]
 }
 const [inland,spit]=west;
 const [north,recognized]=split(east,inland.at(-1));
 const [south,tail]=split(black,spit[0]);
 const [tip,shore]=split(tail,spit.at(-1));
 const [estuary,remainder]=split(shore,inland[0]);
 const outer=[remainder[0],...inland.slice(1,-1),recognized[0]];
 const crossing=[tip[0],tip.at(-1)];
 // Follow the existing coast on each side of the estuary. Never bridge water.
 const islands=country(ua).arcs.slice(1).map(p=>p[0][0]).filter(id=>arc(id)[0][0]>31);
 const coast=[azov,south,estuary,...islands.map(arc)];
 const ring=[recognized,azov,crimea,south,crossing,estuary,outer].flatMap(a=>a.slice(0,-1));
 ring.push(ring[0]);
 const area={type:'MultiPolygon',coordinates:[[ring],...islands.map(id=>[arc(id)])]};
 const remaining=russia.filter(id=>id!==~eastId&&id!==~crimeaId);
 const selected={
   [ru]:lines([north,...remaining.map(arc),...coast]),
   [ua]:lines([north,remainder,tip,...rest.map(arc),
     ...country(ua).arcs.slice(1).flat(2).filter(id=>!islands.includes(id)).map(arc)]),
   disputed:lines(coast)
 };
 return {north:line(north),recognized:line(recognized),claim:lines([outer,crossing]),area,selected}
}
const adminLines=/*ADMIN_LINES*/;
const fineBorders=borderView(world,adminLines.fine),smallBorders=borderView(coarse,adminLines.coarse);
function disputedPoint(x,y){
 return x>31&&x<41&&y>45&&y<51&&d3.geoContains(fineBorders.area,[x,y])
}
function drawBoundaries(stroke){
 const view=zoom>1.42?fineBorders:smallBorders;
 g.save();
 stroke(view.north,'#cfdeec94',.87);
 g.setLineDash([.3,3.2]);stroke(view.recognized,'#eaf5ffcf',1.05);
 g.setLineDash([6,4]);stroke(view.claim,'#24223db3',2.5);stroke(view.claim,'#eedaff',1.3);
 g.restore();
 const visible=zoom>=2&&view.claim.coordinates.some(points=>points.some(([x,y])=>{
   if(isVisible(x,y)<=0)return false;
   const [px,py]=xy(x,y);
   return px>=0&&px<=W&&py>=0&&py<=H
 }));
 $('borderKey').hidden=!visible
}
$('borderKey').onclick=()=>{
 $('about').click();
 $('borderNote').scrollIntoView({block:'nearest'})
};
