// Aircraft type of one flight on one date, when it differs from Flight Config. The weekly schedule keeps its own type.
function create({db}){
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_flight_aircraft(station TEXT NOT NULL,account TEXT NOT NULL,date TEXT NOT NULL,type TEXT NOT NULL,flight TEXT NOT NULL,aircraft TEXT,by TEXT NOT NULL,at TEXT NOT NULL,PRIMARY KEY(station,account,date,type,flight))');
 return {
  // aircraftType null goes back to the usual type; the row stays so the last change can be traced.
  set(f){db.prepare('INSERT INTO has_pbb_flight_aircraft VALUES(@station,@account,@date,@type,@flightNo,@aircraftType,@by,@at) ON CONFLICT(station,account,date,type,flight) DO UPDATE SET aircraft=excluded.aircraft,by=excluded.by,at=excluded.at').run(f);return f;},
  list:(scope,start,end)=>db.prepare('SELECT station,account,date,type,flight AS flightNo,aircraft AS aircraftType,by,at FROM has_pbb_flight_aircraft WHERE aircraft IS NOT NULL AND station=? AND account=? AND date>=? AND date<=? ORDER BY date,type,flight').all(scope.station,scope.account,start,end)
 };
}
module.exports={create};
