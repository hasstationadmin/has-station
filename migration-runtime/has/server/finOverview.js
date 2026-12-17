// FIN workspace: DA completion and HAS delays by Station → Account → Report. Visible to the server owner only.
const {assess}=require('../public/has-da-guide');
const {calculate}=require('../public/has-report-math');
const delayCodes=require('../public/has-delay-codes');
const daSplit=require('./hasDaSplit');
const ZONE='America/Los_Angeles';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const present=value=>value!=null&&String(value).trim()!=='';
function allowed(user,profiles){
 const owners=require('./serverOwners');
 if(owners.isOwner(user))return true;
 try{const employee=profiles?.linked?.(user);return Boolean(employee&&(employee.isServerOwner||owners.isOwner(employee.loginId)||owners.isOwner(employee.email)));}catch{return false;}
}
// One DA report: completion of rows up to today, and the days with HAS delays.
function summarize(model,month,date=today()){
 const calculated=calculate(model.cells),value=address=>model.cells[address]?.formula?calculated[address]:model.cells[address]?.value;
 const lastDay=month<date.slice(0,7)?31:month>date.slice(0,7)?0:+date.slice(8);
 const result=assess(model,calculated),rows=result.rows.filter(row=>row.day<=lastDay);
 const days=[];
 for(const day of model.days){
  if(day.day>lastDay)continue;
  const dayRows=rows.filter(row=>row.day===day.day),flights=[];
  for(let r=day.start;r<=day.end;r++){const text=value('J'+r);if(present(text)&&delayCodes.hasDelayIn(text))flights.push({flight:String(value('C'+r)||''),codes:delayCodes.codesInText(text).filter(delayCodes.isHas),delay:String(text)});}
  const marked=Number(value('M'+day.start)),hasDelays=Math.max(flights.length,Number.isFinite(marked)&&marked>0?marked:0);
  days.push({day:day.day,date:month+'-'+String(day.day).padStart(2,'0'),rows:dayRows.length,complete:dayRows.filter(row=>row.complete).length,missing:dayRows.filter(row=>!row.complete).map(row=>({flight:row.flight,fields:row.missing.map(item=>item.label)})),hasDelays,hasDelayFlights:flights});
 }
 const complete=rows.filter(row=>row.complete).length;
 return {rows:rows.length,complete,completion:rows.length?Math.round(complete/rows.length*100):null,hasDelays:days.reduce((sum,day)=>sum+day.hasDelays,0),days};
}
function register(app,{handler,database,read,template,apply,profiles,pbbDb,prepare=async()=>{}}){
 const fail=(message,status)=>{throw Object.assign(Error(message),{status});};
 const guard=req=>{if(!allowed(req.reportUser,profiles))fail('FIN access denied.',403);};
 app.get('/has-report-api/fin-access',handler(async(req,res)=>{res.json({canAccess:allowed(req.reportUser,profiles)});}));
 app.get('/has-report-api/fin-overview/:month',handler(async(req,res)=>{
  guard(req);const month=req.params.month;if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))fail('Choose a month.',400);
  // Split accounts (LHG) move combined rows into LH / LX before reading.
  const prepared=new Set();for(const row of database().prepare("SELECT scope FROM has_reports WHERE kind='da' AND month=?").all(month)){try{const [station,account]=JSON.parse(row.scope),id=station+'|'+account;if(daSplit.parts({station,account})&&!prepared.has(id)){prepared.add(id);await prepare({station,account},month);}}catch(error){console.error('FIN DA split:',error.message);}}
  const scopes=new Map(),addScope=scope=>{for(const part of daSplit.allScopes(scope)){const id=JSON.stringify([part.station,part.account,part.part||'']);if(!scopes.has(id))scopes.set(id,part);}};
  for(const row of database().prepare("SELECT scope FROM has_reports WHERE kind='da' AND month=?").all(month)){try{const [station,account,part]=JSON.parse(row.scope);if(part)scopes.set(JSON.stringify([station,account,part]),{station,account,part});else addScope({station,account});}catch{}}
  try{const row=pbbDb?.prepare('SELECT data FROM has_pbb_schedule WHERE singleton=1').get();for(const pair of row?JSON.parse(row.data).pairs||[]:[])if(pair.station&&pair.account)addScope({station:pair.station,account:pair.account});}catch{}
  const reports=[];
  for(const scope of scopes.values()){
   const saved=read(scope,'da',month);
   let summary={rows:0,complete:0,completion:null,hasDelays:0,days:[]};
   if(saved.revision){const model=await template('da',month,scope,saved.extraRows);apply(model,saved.values,true);summary=summarize(model,month);}
   reports.push({station:scope.station,account:scope.account,part:scope.part||null,label:daSplit.label(scope),updatedAt:saved.updatedAt||null,...summary});
  }
  reports.sort((a,b)=>Number(b.station==='LAX')-Number(a.station==='LAX')||a.station.localeCompare(b.station)||a.account.localeCompare(b.account)||String(a.part).localeCompare(String(b.part)));
  res.json({month,today:today(),reports,hasDelayCodes:[...delayCodes.HAS]});
 }));
}
module.exports={register,summarize,allowed};
