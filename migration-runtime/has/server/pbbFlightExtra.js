// Flights added for one date only, e.g. a cancelled flight that leaves the next day. They count in the PBB statistics of that date.
function create({db}){
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_flight_extra(station TEXT NOT NULL,account TEXT NOT NULL,date TEXT NOT NULL,type TEXT NOT NULL,flight TEXT NOT NULL,time TEXT NOT NULL,removed INTEGER NOT NULL DEFAULT 0,by TEXT NOT NULL,at TEXT NOT NULL,PRIMARY KEY(station,account,date,type,flight))');
 const weekday=date=>new Date(date+'T12:00:00Z').getUTCDay()||7,legOf=type=>type==='arrival'?'inbound':'outbound';
 const regular=(pairs,f)=>pairs.some(p=>p.station===f.station&&p.account===f.account&&p[legOf(f.type)]?.flightNo===f.flightNo&&p[legOf(f.type)].days.includes(weekday(f.date)));
 return {
  regular,
  // removed keeps the row, so the last change can be traced.
  set(f){db.prepare('INSERT INTO has_pbb_flight_extra VALUES(@station,@account,@date,@type,@flightNo,@time,@removed,@by,@at) ON CONFLICT(station,account,date,type,flight) DO UPDATE SET time=excluded.time,removed=excluded.removed,by=excluded.by,at=excluded.at').run(f);return f;},
  // A flight that the weekly schedule also operates that day is left out, so it never counts twice.
  list:(pairs,start,end)=>db.prepare('SELECT station,account,date,type,flight AS flightNo,time,by,at FROM has_pbb_flight_extra WHERE removed=0 AND date>=? AND date<=? ORDER BY date,type,flight').all(start,end).filter(f=>!regular(pairs,f)),
  // The same shape as a configured pair, but with fixed dates instead of weekdays.
  pair(f){const leg=legOf(f.type),none={flightNo:'',days:[]};return {id:['extra',f.date,f.type,f.flightNo].join('-'),station:f.station,account:f.account,inbound:none,outbound:none,[leg]:{flightNo:f.flightNo,days:[],dates:[f.date],standardTime:f.time,daylightTime:f.time}};}
 };
}
module.exports={create};
