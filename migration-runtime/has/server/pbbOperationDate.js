const times=require('./flightScheduleTime');
const WINDOW_MS=4*3600000,DAY=86400000,OVERNIGHT_BEFORE='04:00';
const localDate=(now,zone='America/Los_Angeles')=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const shiftDate=(date,days)=>new Date(Date.parse(date+'T12:00:00Z')+days*DAY).toISOString().slice(0,10);
// Wall-clock minutes at the station, expressed as a UTC timestamp so it compares directly with "date + HH:MM".
function wallClock(now,zone){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
 return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
}
// The schedule day a checklist belongs to. A pair operates on one day: a departure scheduled earlier in the day than
// its arrival and before 04:00 (e.g. NH106 17:50 / NH105 00:10) leaves after midnight but still belongs to the
// arrival's day. A next-morning departure (e.g. 21:54 arrival / 09:55 departure) belongs to its own day.
// Normally this is the local calendar date; a configured flight whose scheduled time for the previous or next day
// is within 4 hours (and closer than today's) belongs to that day instead, so an overnight departure handled at
// 00:05, or a late 23:30 flight finished after midnight, stays on the day it operates.
function operationDate({pairs=[],station,account,flightNo,movement='arrival',now=new Date()}){
 const date=localDate(now),leg=movement==='tow-in'||movement==='departure'?'outbound':'inbound';
 const matches=pairs.filter(p=>p.station===station&&p.account===account&&p[leg]?.flightNo===flightNo);
 if(!matches.length)return date;
 const clock=wallClock(now,times.zones[station]||'America/Los_Angeles');
 const gap=day=>{const weekday=new Date(day+'T12:00:00Z').getUTCDay()||7;return Math.min(...matches.map(p=>{
  const l=p[leg],t=times.scheduledTime(l,day,station);if(!t||!Array.isArray(l.days)||!l.days.includes(weekday))return Infinity;
  const arrival=leg==='outbound'?times.scheduledTime(p.inbound,day,station):'',overnight=arrival&&t<arrival&&t<OVERNIGHT_BEFORE;
  return Math.abs(Date.parse(day+'T'+t+':00Z')+(overnight?DAY:0)-clock);
 }));};
 let best=date,bestGap=gap(date);
 for(const day of [shiftDate(date,-1),shiftDate(date,1)]){const g=gap(day);if(g<=WINDOW_MS&&g<bestGap){best=day;bestGap=g;}}
 return best;
}
module.exports={operationDate,shiftDate,localDate,WINDOW_MS};
