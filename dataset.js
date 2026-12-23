function unpack(s){
 if(Uint8Array.fromBase64)return fflate.inflateSync(Uint8Array.fromBase64(s));
 const bytes=atob(s),a=new Uint8Array(bytes.length);
 for(let i=0;i<bytes.length;i++)a[i]=bytes.charCodeAt(i);
 return fflate.inflateSync(a)
}
const atlasPayload='__ATLAS__';
const geo=JSON.parse(new TextDecoder().decode(unpack(atlasPayload)));
const atlas='data:image/jpeg;base64,__RELIEF__';
// NASA POWER MERRA-2, SYN1deg 1 degree monthly climatology 2001-2020.
// T2M, RH2M, WS10M, CLOUD_AMT_DAY, CLRSKY_DAYS / days in month. Delta encoded.
const weather=unpack('__CLIMATE__');
for(let i=1;i<weather.length;i++)weather[i]+=weather[i-1];
const ncells=777600;
function cell(lon,lat,m){
 return ((m-1)*180+Math.min(179,Math.floor(lat+90)))*360+Math.floor(((lon+180)%360+360)%360)
}
function climateAt(lon,lat,m){
 let k=cell(lon,lat,m);
 return {temp:(weather[k]-140)/2,humidity:weather[k+ncells],wind:weather[k+ncells*2]/10}
}
function dayCloudAt(lon,lat,m){let v=weather[cell(lon,lat,m)+ncells*3];return v===255?null:v}
function clearAt(lon,lat,m){let v=weather[cell(lon,lat,m)+ncells*4];return v===255?null:v}

// Total clear-sky days for each calendar month in the 20-year record.
const dayBytes=unpack('__DAYS__');
const clearDays=new DataView(dayBytes.buffer,dayBytes.byteOffset,dayBytes.byteLength);
function daysAt(lon,lat,m){
 const count=clearDays.getUint16(cell(lon,lat,m)*2,true);
 return count===65535?null:count/20
}
