// FIN workspace: DA completion and HAS delays by Station → Account → Report. Visible to the server owner only.
const {assess}=require('../public/has-da-guide');
const {calculate,format}=require('../public/has-report-math');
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
// A DA row counts when it holds flight data (C–K); the per-day # flights / HAS Delay cells alone do not make it a flight.
const flightRow=(value,row)=>[...'CDEFGHIJK'].some(c=>present(value(c+row)));
function summarize(model,month,date=today()){
 const calculated=calculate(model.cells),value=address=>model.cells[address]?.formula?calculated[address]:model.cells[address]?.value;
 const lastDay=month<date.slice(0,7)?31:month>date.slice(0,7)?0:+date.slice(8);
 const result=assess(model,calculated),rows=result.rows.filter(row=>row.day<=lastDay&&flightRow(value,row.row));
 const days=[];
 for(const day of model.days){
  if(day.day>lastDay)continue;
  const dayRows=rows.filter(row=>row.day===day.day),flights=[];
  for(let r=day.start;r<=day.end;r++){const text=value('J'+r);if(present(text)&&delayCodes.hasDelayIn(text))flights.push({flight:String(value('C'+r)||''),codes:delayCodes.codesInText(text).filter(delayCodes.isHas),delay:String(text)});}
  // Flights per aircraft type (departure rows with ATD written) and flights with any delay text / code.
  const types={},delayFlights=[];for(let r=day.start;r<=day.end;r++){const type=String(value('D'+r)??'').trim();if(type&&present(value('H'+r)))types[type]=(types[type]||0)+1;const text=value('J'+r);if(present(text)&&(delayCodes.codesInText(text).length||/\bDELAY\b/i.test(String(text))))delayFlights.push({flight:String(value('C'+r)||''),delay:String(text)});}
  const dayFlights=Number(value('L'+day.start));
  const marked=Number(value('M'+day.start)),hasDelays=Math.max(flights.length,Number.isFinite(marked)&&marked>0?marked:0);
  days.push({day:day.day,date:month+'-'+String(day.day).padStart(2,'0'),rows:dayRows.length,complete:dayRows.filter(row=>row.complete).length,missing:dayRows.filter(row=>!row.complete).map(row=>({flight:row.flight,fields:row.missing.map(item=>item.label)})),hasDelays,hasDelayFlights:flights,types,flights:Number.isFinite(dayFlights)?dayFlights:0,delayFlights});
 }
 const complete=rows.filter(row=>row.complete).length;
 return {rows:rows.length,complete,completion:rows.length?Math.round(complete/rows.length*100):null,hasDelays:days.reduce((sum,day)=>sum+day.hasDelays,0),flights:days.reduce((sum,day)=>sum+day.flights,0),days};
}
// The DA itself, read-only: every day of the month with its flight rows, missing cells and HAS delay rows.
function table(model){
 const calculated=calculate(model.cells),raw=address=>model.cells[address]?.formula?calculated[address]:model.cells[address]?.value;
 const shown=address=>{const value=raw(address);if(value==null||value==='')return '';try{return String(format(value,model.cells[address]||{}));}catch{return String(value);}};
 const missing=new Set();const result=assess(model,calculated);for(const row of result.rows)if(flightRow(raw,row.row))for(const item of row.missing)missing.add(item.address);for(const item of result.sharedMissing||[])missing.add(item.address);
 const days=model.days.map(day=>{
  const rows=[];for(let r=day.start;r<=day.end;r++){const cells={};for(const c of 'CDEFGHIJK')cells[c]=shown(c+r);rows.push({row:r,cells,missing:[...'CDEFGHIJK'].filter(c=>missing.has(c+r)),hasDelay:delayCodes.hasDelayIn(raw('J'+r))});}
  // Empty rows are left out; a day without flights still shows one blank row.
  const used=rows.filter(row=>flightRow(raw,row.row));
  return {day:day.day,weekday:shown('B'+day.start),flights:shown('L'+day.start),hasDelays:shown('M'+day.start),rows:used.length?used:rows.slice(0,1)};
 });
 // The sheet's month totals: the row above "OTP" holds # Flights / HAS Delays, the OTP row holds on-time flights and OTP %.
 const otp=Object.keys(model.cells).map(a=>/^K(\d+)$/.exec(a)).find(m=>m&&String(model.cells[m[0]]?.value||'').trim().toUpperCase()==='OTP');
 const row=otp?Number(otp[1]):0;
 const total=address=>{const text=shown(address);return /^#/.test(text)?'—':text;};// e.g. OTP is #DIV/0! with no flights
 const totals=row?{flights:total('L'+(row-1)),hasDelays:total('M'+(row-1)),otpFlights:total('L'+row),otp:total('M'+row)}:null;
 return {days,totals};
}
function register(app,{handler,database,read,template,apply,profiles,pbbDb,prepare=async()=>{},exportDa}){
 const fail=(message,status)=>{throw Object.assign(Error(message),{status});};
 // DA summaries and tables are cached per report and revision (summaries also per day, since they count up to today).
 const summaries=new Map(),tables=new Map(),preparedAt=new Map(),templates=new Map();
 // The DA layout depends only on month, added rows and the LAX/MU web-only columns, so one copy serves every account.
 const daTemplate=async(month,scope,extraRows={})=>{const id=month+'|'+JSON.stringify(extraRows||{})+'|'+(scope.station==='LAX'&&scope.account==='MU');let base=templates.get(id);if(!base){base=await template('da',month,scope,extraRows);templates.set(id,base);if(templates.size>40)templates.delete(templates.keys().next().value);}return structuredClone(base);};
 const guard=req=>{if(!allowed(req.reportUser,profiles))fail('FIN access denied.',403);};
 app.get('/has-report-api/fin-access',handler(async(req,res)=>{res.json({canAccess:allowed(req.reportUser,profiles)});}));
 app.get('/has-report-api/fin-export/:month',handler(async(req,res)=>{
  guard(req);const month=req.params.month;if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))fail('Choose a month.',400);
  const station=String(req.query.station||'').toUpperCase(),account=String(req.query.account||'').toUpperCase();if(!station||!account)fail('Choose a report.',400);
  const scope=daSplit.parts({station,account})?daSplit.scopeFor({station,account},req.query.part):{station,account};
  const {bytes,filename}=await exportDa(scope,month);
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').attachment(filename).send(bytes);
 }));
 app.get('/has-report-api/fin-report/:month',handler(async(req,res)=>{
  guard(req);const month=req.params.month;if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))fail('Choose a month.',400);
  const station=String(req.query.station||'').toUpperCase(),account=String(req.query.account||'').toUpperCase();if(!station||!account)fail('Choose a report.',400);
  const scope=daSplit.parts({station,account})?daSplit.scopeFor({station,account},req.query.part):{station,account};
  const saved=read(scope,'da',month),id=daSplit.storageKey(scope)+'|'+month,hit=tables.get(id);
  if(hit&&hit.revision===saved.revision)return res.json({month,station,account,part:scope.part||null,label:daSplit.label(scope),updatedAt:saved.updatedAt||null,updatedBy:saved.updatedBy||'',days:hit.days,totals:hit.totals});
  const model=await daTemplate(month,scope,saved.extraRows);apply(model,saved.values,true);
  res.json({month,station,account,part:scope.part||null,label:daSplit.label(scope),updatedAt:saved.updatedAt||null,updatedBy:saved.updatedBy||'',...(()=>{const {days,totals}=table(model);tables.set(id,{revision:saved.revision,days,totals});if(tables.size>100)tables.delete(tables.keys().next().value);return {days,totals};})()});
 }));
 app.get('/has-report-api/fin-overview/:month',handler(async(req,res)=>{
  guard(req);const month=req.params.month;if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))fail('Choose a month.',400);
  // Split accounts (LHG) move combined rows into LH / LX before reading.
  const prepared=new Set(),now=Date.now();if(now-(preparedAt.get(month)||0)<600000)prepared.add('*');else preparedAt.set(month,now);for(const row of database().prepare("SELECT scope FROM has_reports WHERE kind='da' AND month=?").all(month)){try{const [station,account]=JSON.parse(row.scope),id=station+'|'+account;if(daSplit.parts({station,account})&&!prepared.has('*')&&!prepared.has(id)){prepared.add(id);await prepare({station,account},month);}}catch(error){console.error('FIN DA split:',error.message);}}
  const scopes=new Map(),addScope=scope=>{for(const part of daSplit.allScopes(scope)){const id=JSON.stringify([part.station,part.account,part.part||'']);if(!scopes.has(id))scopes.set(id,part);}};
  for(const row of database().prepare("SELECT scope FROM has_reports WHERE kind='da' AND month=?").all(month)){try{const [station,account,part]=JSON.parse(row.scope);if(part)scopes.set(JSON.stringify([station,account,part]),{station,account,part});else addScope({station,account});}catch{}}
  try{const row=pbbDb?.prepare('SELECT data FROM has_pbb_schedule WHERE singleton=1').get();for(const pair of row?JSON.parse(row.data).pairs||[]:[])if(pair.station&&pair.account)addScope({station:pair.station,account:pair.account});}catch{}
  const reports=[];
  for(const scope of scopes.values()){
   const saved=read(scope,'da',month);
   let summary={rows:0,complete:0,completion:null,hasDelays:0,days:[]};
   if(saved.revision){const id=daSplit.storageKey(scope)+'|'+month,hit=summaries.get(id),day=today();if(hit&&hit.revision===saved.revision&&hit.day===day)summary=hit.summary;else{const model=await daTemplate(month,scope,saved.extraRows);apply(model,saved.values,true);summary=summarize(model,month);summaries.set(id,{revision:saved.revision,day,summary});if(summaries.size>500)summaries.delete(summaries.keys().next().value);}}
   reports.push({station:scope.station,account:scope.account,part:scope.part||null,label:daSplit.label(scope),updatedAt:saved.updatedAt||null,...summary});
  }
  reports.sort((a,b)=>Number(b.station==='LAX')-Number(a.station==='LAX')||a.station.localeCompare(b.station)||a.account.localeCompare(b.account)||String(a.part).localeCompare(String(b.part)));
  res.json({month,today:today(),reports,hasDelayCodes:[...delayCodes.HAS]});
 }));
}
module.exports={register,summarize,table,allowed};
