const times=require('./flightScheduleTime');
const DAY=86400000,OVERNIGHT_BEFORE='02:00';
// Wall-clock time at the station as a UTC timestamp, so it compares directly with "date + HH:MM".
function wallClock(at,zone){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(at).map(x=>[x.type,x.value]));
 return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
}
// Minutes between a checklist's scheduled flight time (station local, on the record's schedule day) and when it was
// submitted. Null when the flight has no configured time, so unscheduled checklists are never flagged.
function submitDelay(record,at,pairs=[]){
 if(!at||!Number.isFinite(Date.parse(at)))return null;
 const movement=record.movement||record.type||'arrival',leg=movement==='tow-in'||movement==='departure'?'outbound':'inbound';
 const pair=pairs.find(p=>p.station===record.station&&p.account===record.account&&p[leg]?.flightNo===record.flightNo);
 const time=pair&&times.scheduledTime(pair[leg],record.date,record.station);
 if(!time)return null;
 const scheduled=Date.parse(record.date+'T'+time+':00Z')+(leg==='outbound'&&time<OVERNIGHT_BEFORE&&!pair[leg].dates?DAY:0);
 if(!Number.isFinite(scheduled))return null;
 return {scheduledTime:time,delayMinutes:Math.round((wallClock(new Date(at),times.zones[record.station]||'America/Los_Angeles')-scheduled)/60000)};
}
module.exports={submitDelay};
