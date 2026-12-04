const {scheduledTime}=require('./flightScheduleTime');
const {valid}=require('../public/has-pbb-time');
const {moveValues,validateRows}=require('./hasReportRows');
const normalize=value=>String(value??'').replace(/\s/g,'').toUpperCase();
const blank=value=>value==null||String(value).trim()==='';

// Config owns aircraft and scheduled times; preserve actual movement and other manual data.
function planFlights(model,saved,pairs,records,scope,month){
 const values={...saved.values},changes={};
 const value=address=>values[address]??model.cells[address]?.value;
 const put=(address,text)=>{values[address]=text;changes[address]=text;};
 for(const day of model.days){
  const date=month+'-'+String(day.day).padStart(2,'0'),weekday=new Date(date+'T12:00:00Z').getUTCDay()||7,used=new Set();
  const legs=pairs.filter(p=>p.station===scope.station&&p.account===scope.account).flatMap(p=>[['arrival',p.inbound],['departure',p.outbound]]).filter(([,leg])=>leg?.days.includes(weekday));
  for(const [type,leg] of legs){
   const matches=[];
   for(let row=day.start;row<=day.end;row++)if(!used.has(row)&&normalize(value('C'+row))===normalize(leg.flightNo))matches.push(row);
   // Ambiguous existing rows are left for the report editor to resolve.
   if(matches.length>1)continue;
   let row=matches[0];
   if(row===undefined){
    for(let candidate=day.start;candidate<=day.end;candidate++)if(!used.has(candidate)&&'CDEFGHIJKOP'.split('').every(col=>blank(value(col+candidate)))){row=candidate;break;}
    if(row===undefined)return {expand:day};
    put('C'+row,leg.flightNo);
   }
   used.add(row);
   const scheduledAddress=(type==='departure'?'G':'E')+row,scheduled=scheduledTime(leg,date,scope.station);
   if(scheduled&&value(scheduledAddress)!==scheduled)put(scheduledAddress,scheduled);
   const aircraft=String(leg.aircraftType||'').trim(),aircraftAddress='D'+row;
   if(aircraft&&value(aircraftAddress)!==aircraft)put(aircraftAddress,aircraft);
   const address=(type==='departure'?'H':'F')+row;
   if(!blank(value(address)))continue;
   const record=records.filter(r=>r.station===scope.station&&r.account===scope.account&&r.date===date&&r.type===type&&normalize(r.flightNo)===normalize(leg.flightNo)&&r.signatures?.driver&&valid(r.blockTime)).sort((a,b)=>Date.parse(b.signatures.driver.at)-Date.parse(a.signatures.driver.at))[0];
   if(record)put(address,record.blockTime);
  }
  if(scope.station==='LAX'&&scope.account==='MU'){
   const outbound=new Set(legs.filter(([type])=>type==='departure').map(([,leg])=>normalize(leg.flightNo)));
   let count=0;for(let row=day.start;row<=day.end;row++)if(outbound.has(normalize(value('C'+row)))||normalize(value('C'+row))&&['G','H'].some(c=>!blank(value(c+row))))count++;
   if(count&&value('L'+day.start)!==count)put('L'+day.start,count);
  }
 }
 return {values,changes};
}

function createConfigFlightSync({pbbDatabase,database,read,key,template,live}){
 const exists=name=>pbbDatabase.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
 return async(scope,month)=>{
  if(!exists('has_pbb_schedule'))return;
  for(let attempt=0;attempt<3;attempt++){
   const snapshot=read(scope,'da',month),schedule=pbbDatabase.prepare('SELECT data FROM has_pbb_schedule WHERE singleton=1').get();
   const pairs=schedule?JSON.parse(schedule.data).pairs:[];
   if(!pairs.some(p=>p.station===scope.station&&p.account===scope.account))return;
   const records=exists('has_pbb_records')?pbbDatabase.prepare('SELECT data FROM has_pbb_records WHERE station=? AND account=? AND date>=? AND date<?').all(scope.station,scope.account,month+'-01',month+'-32').map(r=>JSON.parse(r.data)):[];
   let saved={...snapshot,values:{...snapshot.values},formats:{...snapshot.formats},extraRows:{...snapshot.extraRows}},plan;
   for(let pass=0;pass<201;pass++){
    const model=await template('da',month,scope,saved.extraRows);
    plan=planFlights(model,saved,pairs,records,scope,month);
    if(!plan.expand)break;
    const day=plan.expand,at=day.end+1;
    saved.extraRows=validateRows({...saved.extraRows,[day.day]:(saved.extraRows[day.day]||0)+1});
    saved.values=moveValues(saved.values,at,1,model);saved.formats=moveValues(saved.formats,at,1,model);
    saved.layoutRevision=(saved.layoutRevision||0)+1;
   }
   if(plan.expand)throw Error('Too many configured flights for this DA month.');
   if(!Object.keys(plan.changes).length&&saved.layoutRevision===snapshot.layoutRevision)return;
   const written=database().transaction(()=>{
    const latest=read(scope,'da',month);
    if(latest.revision!==snapshot.revision||pbbDatabase.prepare('SELECT data FROM has_pbb_schedule WHERE singleton=1').get()?.data!==schedule.data)return false;
    const at=new Date().toISOString(),data={...saved,values:plan.values,revision:latest.revision+1,updatedAt:at,updatedBy:'Flight Config',history:[...(latest.history||[]),{at,name:'Flight Config',action:'Synced configured flights, A/C TYPE, STA / STD and available ATA / ATD',cells:Object.keys(plan.changes)}].slice(-30)};
    database().prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(scope),'da',month,JSON.stringify(data));return true;
   })();
   if(written){live.publish(scope,'da',month);return;}
  }
  throw Error('DA changed while filling configured flights. Reload and retry.');
 };
}
module.exports={planFlights,createConfigFlightSync};
