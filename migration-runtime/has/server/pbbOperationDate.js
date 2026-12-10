const times=require('./flightScheduleTime');
const WINDOW_MS=4*3600000;
const localDate=(now,zone='America/Los_Angeles')=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const shiftDate=(date,days)=>new Date(Date.parse(date+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
// Wall-clock minutes at the station, expressed as a UTC timestamp so it compares directly with "date + HH:MM".
function wallClock(now,zone){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
 return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
}
// The schedule day a checklist belongs to. Normally the local calendar date; a configured flight whose scheduled
// time on the previous or next day is within 4 hours (and closer than today's) belongs to that day instead, so a
// 00:10 departure handled at 23:50 is filed under the departure date, and a late 23:30 flight can be finished after midnight.
function operationDate({pairs=[],station,account,flightNo,movement='arrival',now=new Date()}){
 const date=localDate(now),leg=movement==='tow-in'||movement==='departure'?'outbound':'inbound';
 const legs=pairs.filter(p=>p.station===station&&p.account===account&&p[leg]?.flightNo===flightNo).map(p=>p[leg]);
 if(!legs.length)return date;
 const clock=wallClock(now,times.zones[station]||'America/Los_Angeles');
 const gap=day=>{const weekday=new Date(day+'T12:00:00Z').getUTCDay()||7;return Math.min(...legs.map(l=>{const t=times.scheduledTime(l,day,station);return t&&Array.isArray(l.days)&&l.days.includes(weekday)?Math.abs(Date.parse(day+'T'+t+':00Z')-clock):Infinity;}));};
 let best=date,bestGap=gap(date);
 for(const day of [shiftDate(date,-1),shiftDate(date,1)]){const g=gap(day);if(g<=WINDOW_MS&&g<bestGap){best=day;bestGap=g;}}
 return best;
}
module.exports={operationDate,shiftDate,localDate,WINDOW_MS};
