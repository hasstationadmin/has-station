// Flights that did not operate on one date. They stay in Flight Schedule but are left out of the PBB statistics.
function create({db}){
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_flight_off(station TEXT NOT NULL,account TEXT NOT NULL,date TEXT NOT NULL,type TEXT NOT NULL,flight TEXT NOT NULL,reason TEXT,by TEXT NOT NULL,at TEXT NOT NULL,PRIMARY KEY(station,account,date,type,flight))');
 const key=f=>[f.station,f.account,f.date,f.type,f.flightNo].join('/');
 const COLUMNS='station,account,date,type,flight AS flightNo,reason,by,at';
 return {
  key,
  // reason null puts the flight back; the row stays so the last change can be traced.
  set(f){db.prepare('INSERT INTO has_pbb_flight_off VALUES(@station,@account,@date,@type,@flightNo,@reason,@by,@at) ON CONFLICT(station,account,date,type,flight) DO UPDATE SET reason=excluded.reason,by=excluded.by,at=excluded.at').run(f);return f;},
  // Dates taken out, per flight, for the schedule-day lookup.
  dates:(f,rows)=>rows.filter(o=>o.station===f.station&&o.account===f.account&&o.type===f.type&&o.flightNo===f.flightNo).map(o=>o.date),
  all:(start,end)=>db.prepare('SELECT '+COLUMNS+' FROM has_pbb_flight_off WHERE reason IS NOT NULL AND date>=? AND date<=?').all(start,end),
  keys:(start,end)=>new Set(db.prepare('SELECT '+COLUMNS+' FROM has_pbb_flight_off WHERE reason IS NOT NULL AND date>=? AND date<=?').all(start,end).map(key)),
  list:(scope,start,end)=>db.prepare('SELECT '+COLUMNS+' FROM has_pbb_flight_off WHERE reason IS NOT NULL AND station=? AND account=? AND date>=? AND date<=? ORDER BY date,type,flight').all(scope.station,scope.account,start,end)
 };
}
module.exports={create};
