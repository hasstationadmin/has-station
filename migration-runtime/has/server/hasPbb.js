const crypto=require('node:crypto');
const items=require('../public/has-pbb-data');
const terminalLicense=require('../public/pbb-terminal-license');
const employeeAccounts=require('../public/employee-account-groups');
const employeePositions=require('../public/employee-positions');
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const {pdfAvailable,pruneExpiredPdfs,spotterSubmittedAt,driverSubmittedAt}=require('./hasPbbRetention');
function registerHasPbb(app,{store,employees,profiles,authenticate,client,buildPdf=require('./hasPbbPdf').buildHasPbbPdf,sendProblemEmail,syncFlightTime,resolvePdfTime,publicFlightLookup,pdfDir}){
 const db=store.db,pdfFiles=require('./hasPbbPdfFiles').createPbbPdfFiles(db,{dir:pdfDir!==undefined?pdfDir:db.memory||!db.name||db.name===':memory:'?null:require('path').join(require('path').dirname(db.name),'pbb-pdf')}),flightStreams=new Set(),streams=new Set(),jobs=new Map(),gateEpoch=crypto.randomUUID();let gateRevision=0;
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_records(id TEXT PRIMARY KEY, station TEXT NOT NULL, account TEXT NOT NULL, date TEXT NOT NULL, flight TEXT NOT NULL, bridge TEXT NOT NULL, data TEXT NOT NULL, pdf BLOB, UNIQUE(station,account,date,flight,bridge))');
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_flights(station TEXT NOT NULL, account TEXT NOT NULL, flight TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(station,account,flight))');
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_gates(station TEXT NOT NULL,account TEXT NOT NULL,flight TEXT NOT NULL,data TEXT NOT NULL,expires TEXT NOT NULL,PRIMARY KEY(station,account,flight))');
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_schedule(singleton INTEGER PRIMARY KEY CHECK(singleton=1),data TEXT NOT NULL)');
 db.prepare('INSERT OR IGNORE INTO has_pbb_schedule VALUES(1,?)').run(JSON.stringify({revision:1,pairs:[]}));
 // Flights taken out of the PBB statistics for one date (reason: 'none' = no flight that day, 'cancelled', 'direct' = direct move). reason NULL = put back; the row keeps who changed it last.
 const flightOff=require('./pbbFlightOff').create({db}),flightExtra=require('./pbbFlightExtra').create({db}),flightAircraft=require('./pbbFlightAircraft').create({db}),opsDuty=require('./pbbOpsDuty').create({db});
 const schedule=()=>{const data=JSON.parse(db.prepare('SELECT data FROM has_pbb_schedule WHERE singleton=1').get().data);data.pairs=data.pairs.map(pair=>{const {opsArrivalSpotter,towMovements,...clean}=pair;return clean;});return data;};
 // QA display policy is independent of employee memberships and operational schedules.
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_qa_accounts(singleton INTEGER PRIMARY KEY CHECK(singleton=1),revision INTEGER NOT NULL,hidden TEXT NOT NULL)');
 const qaAccountOptions=()=>{
  const roster=employees.get(),stored=db.prepare('SELECT hidden FROM has_pbb_qa_accounts WHERE singleton=1').get();
  return [...new Map([...schedule().pairs,...(roster.accounts||[]),...roster.employees,...db.prepare('SELECT DISTINCT station,account FROM has_pbb_records').all(),...(stored?JSON.parse(stored.hidden):[])].filter(scope=>!employeeAccounts.isHeadquarter(scope)).map(scope=>[employeeAccounts.key(scope),employeeAccounts.scope(scope)])).values()].sort((a,b)=>a.station.localeCompare(b.station)||a.account.localeCompare(b.account));
 };
 const qaAccountPolicy=()=>{const row=db.prepare('SELECT revision,hidden FROM has_pbb_qa_accounts WHERE singleton=1').get();return row?{revision:row.revision,hidden:JSON.parse(row.hidden)}:{revision:0,hidden:qaAccountOptions().filter(scope=>scope.account==='CBS')};};
 const saveQaAccounts=db.transaction((body,permittedScopes=null)=>{
  const current=qaAccountPolicy();if(body?.revision!==current.revision)fail('Account display settings changed. Reopen the dialog and try again.',409);
  const allowed=scope=>!permittedScopes||permittedScopes.some(value=>employeeAccounts.same(value,scope));
  const known=new Set(qaAccountOptions().filter(allowed).map(employeeAccounts.key));
  if(!Array.isArray(body.hidden)||body.hidden.length>known.size||body.hidden.some(scope=>!scope||typeof scope.station!=='string'||typeof scope.account!=='string'||!known.has(employeeAccounts.key(scope))))fail('Choose valid station and account pairs.');
  const hidden=[...new Map([...current.hidden.filter(scope=>!allowed(scope)),...body.hidden].map(scope=>[employeeAccounts.key(scope),employeeAccounts.scope(scope)])).values()];
  db.prepare('INSERT INTO has_pbb_qa_accounts VALUES(1,?,?) ON CONFLICT(singleton) DO UPDATE SET revision=excluded.revision,hidden=excluded.hidden').run(current.revision+1,JSON.stringify(hidden));
  return {...qaAccountPolicy(),hidden:qaAccountPolicy().hidden.filter(allowed),accounts:qaAccountOptions().filter(allowed)};
 });
 // One confirmed gate serves everyone on that flight for the day; the same flight number is back about 24 hours later.
 const GATE_LOCK_HOURS=8;
 // G09 and G9 are the same gate.
 const gateKey=gate=>String(gate||'').replace(/(^|[A-Z-])0+(?=\d)/g,'$1'),sameGate=(a,b)=>gateKey(a)===gateKey(b);
 const gateLocks=e=>{db.prepare('DELETE FROM has_pbb_gates WHERE expires<=?').run(store.now().toISOString());return db.prepare('SELECT data FROM has_pbb_gates WHERE station=? AND account=?').all(e.station,e.account).map(row=>JSON.parse(row.data));};
 const defaultFlights=e=>db.prepare('SELECT flight FROM has_pbb_flights WHERE station=? AND account=? ORDER BY flight').all(e.station,e.account).map(r=>r.flight);
 const scopedSchedule=e=>schedule().pairs.filter(pair=>pair.station===e.station&&pair.account===e.account);
 const requireManager=e=>{if(e.position!=='Manager')fail('Only a Manager can add or delete default flights.',403);};
 const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(store.now());
 // Schedule day of a checklist: a departure scheduled before 02:00 (e.g. NH105 00:10) belongs to the previous day (see pbbOperationDate).
 // Weekly schedule around today, without the dates taken out and with the flights added for one date.
 const operatingPairs=()=>{
  const from=opDates.shiftDate(today(),-1),to=opDates.shiftDate(today(),1),pairs=schedule().pairs,off=flightOff.all(from,to),keys=flightOff.keys(from,to);
  const leg=(pair,name,type)=>({...pair[name],off:flightOff.dates({station:pair.station,account:pair.account,type,flightNo:pair[name]?.flightNo},off)});
  return [...pairs.map(pair=>({...pair,inbound:leg(pair,'inbound','arrival'),outbound:leg(pair,'outbound','departure')})),...flightExtra.list(pairs,from,to).filter(f=>!keys.has(flightOff.key(f))).map(flightExtra.pair)];
 };
 // What employees can pick: the weekly flights plus the ones added for the day they would be filed under now.
 const staffSchedule=e=>{
  const own=scopedSchedule(e);if(!own.length&&defaultFlights(e).length)return own;
  const pairs=operatingPairs(),known=(name,flightNo)=>own.some(pair=>pair[name]?.flightNo===flightNo);
  return [...own,...pairs.filter(pair=>pair.station===e.station&&pair.account===e.account).filter(pair=>{const name=pair.inbound.dates?'inbound':pair.outbound.dates?'outbound':'';return name&&!known(name,pair[name].flightNo)&&operationDate({station:e.station,account:e.account,flightNo:pair[name].flightNo,movement:name==='inbound'?'arrival':'departure'},pairs)===pair[name].dates[0];})];
 };
 const opDates=require('./pbbOperationDate'),operationDate=(r,pairs=operatingPairs())=>opDates.operationDate({pairs,station:r.station,account:r.account,flightNo:r.flightNo,movement:r.movement||r.type||'arrival',now:store.now()});
 const {createPbbHistory,roleToken}=require('./pbbHistory'),history=createPbbHistory(db);
 const delegation=require('./permissionDelegation').createDelegation({employees,profiles});
 app.get('/pbb-history-api',async(req,res)=>{res.set('Cache-Control','private, no-store');try{const user=await authenticate(req);profiles.status(user);const me=profiles.linked(user);if(!me||me.accountDisabled||me.accountStatusPending)fail('Employee access required.',403);const id=typeof req.query.employeeId==='string'?req.query.employeeId:me.id,target=((employees.getAll||employees.get).call(employees).employees||[]).find(row=>row.id===id&&!row.mergedInto);if(!target)fail('Employee not found.',404);const scopes=delegation.isAdmin(user)||id===me.id?null:delegation.scopes(user,target);if(scopes!==null&&!scopes.length)fail('This employee history is outside your management scope.',403);res.json(history.list(id,{role:req.query.role||'',limit:req.query.limit,cursor:req.query.cursor||'',scopes}));}catch(error){res.status(error.status||401).json({error:error.status?error.message:'Sign in required.'});}});
 const get=id=>{const row=db.prepare('SELECT data FROM has_pbb_records WHERE id=?').get(id);if(!row)fail('Checklist not found',404);return JSON.parse(row.data);};
 const put=r=>{history.capture(r);db.prepare('UPDATE has_pbb_records SET data=? WHERE id=?').run(JSON.stringify(r),r.id);return r;};
 const problemMail=require('./hasPbbProblemMail').createProblemMailer({db,employees,now:()=>store.now(),...(sendProblemEmail?{sendEmail:sendProblemEmail}:{})});
 const same=(a,b)=>a.station===b.station&&a.account===b.account;
 const stationManager=row=>row?.stationOnly&&employeeAccounts.stationOnlyAllowed(row);
 const isOps=row=>employeeAccounts.same(row,{station:'LAX',account:'OPS'});
 const selectedHeader=req=>require('./workspaceScope').parseWorkspaceAccount(req.get('X-Workspace-Account'));
 const assignedAccounts=row=>[...new Map((isOps(row)?employees.get().accounts.filter(a=>!employeeAccounts.isHeadquarter(a)):[employeeAccounts.scope(row),...(row.additionalAccounts||[]).slice(0,2).map(employeeAccounts.scope)]).map(scope=>[employeeAccounts.key(scope),scope])).values()];
 const stationSafety=row=>!!row&&!row.accountDisabled&&!row.accountStatusPending&&employeePositions.normalize(row.position)==='Safety Advocate'&&!!row.station&&!employeeAccounts.isHeadquarter({station:row.station});
 const opsPbb=require('./pbbOpsAccess').createOpsPbbAccess({employees});
 const ownAccounts=row=>isOps(row)?opsPbb.accounts(row):stationSafety(row)?employees.get().accounts.filter(scope=>!employeeAccounts.isHeadquarter(scope)&&employeeAccounts.normalize(scope.station)===employeeAccounts.normalize(row.station)):require('./roleAccountAccess').accounts(row,employees.get().accounts.filter(scope=>!employeeAccounts.isHeadquarter(scope)),{admin:require('./workspaceScope').isWorkspaceAdmin(null,row),assigned:assignedAccounts(row)}).filter(scope=>employeeAccounts.normalize(scope.station)===employeeAccounts.normalize(row.station));
 // LAX/OPS as 2nd or 3rd account: sign for the LAX airlines too. Dashboards and flight setup keep to ownAccounts.
 const opsSecondary=row=>!isOps(opsPbb.original(row)||{})&&!stationSafety(row)&&opsPbb.member(row);
 const accounts=row=>{const own=ownAccounts(row);return opsSecondary(row)&&employeeAccounts.normalize(row.station)==='LAX'?[...own,...opsPbb.accounts(row).filter(scope=>!own.some(a=>employeeAccounts.same(a,scope)))]:own;};
 function employee(user,scope,accountsOf=accounts){profiles.status(user);const row=profiles.linked(user);if(!row)fail('Link your employee account in My Profile first.',403);if(row.accountDisabled||row.accountStatusPending)fail('Employee access required.',403);if(scope?.station!==undefined||scope?.account!==undefined){if(typeof scope.station!=='string'||typeof scope.account!=='string'||!scope.station.trim()||!scope.account.trim())fail('Select a station and account.',400);const selected=accountsOf(row).find(a=>employeeAccounts.same(a,employeeAccounts.scope(scope)));if(!selected)fail('You are not assigned to this station/account.',403);return {...row,...selected,...(stationSafety(row)?{stationOnly:false}:{})};}const available=accountsOf(row),selected=available.find(scope=>employeeAccounts.same(scope,row))||available[0];if(!selected)fail('No Station / Account access is configured for your Role.',403);return {...row,...selected,...(stationSafety(row)?{stationOnly:false}:{})};}
 const dashboard=user=>require('./serverOwners').isOwner(user);
 const pbbAccess=row=>isOps(opsPbb.original(row))?opsPbb.allows(row):stationSafety(row)||opsSecondary(row)&&opsPbb.allows(row)&&!ownAccounts(opsPbb.original(row)).some(scope=>employeeAccounts.same(scope,row))||require('./personalAccess').permitted(row,'pbb.access',true);
 const configEditor=user=>opsPbb.manager(profiles.linked(user))||require('./serverOwners').isOwner(user)||stationSafety(profiles.linked(user))||(require('./personalAccess').configured(profiles.linked(user))?!!require('./personalAccess').scopes(profiles.linked(user),'pbb.configure')?.length:['Supervisor','Business Manager'].includes(employeePositions.permissionRole(profiles.linked(user)?.position)));
 const globalDashboard=user=>['lax@mu.com','nextweek1216@gmail.com','lake@mu.com','lake.xia@hallmark-aviation.com','demo@hm.com'].includes(String(user.email||'').trim().toLowerCase());
 const businessManager=user=>employeePositions.permissionRole(profiles.linked(user)?.position)==='Business Manager';
 const permissionPage=require('./pagePermissions').pagePermissions;
 const qaPermissions=permissionPage(db,'qa',()=>employees.get().employees);
 const flightPermissions=permissionPage(db,'qa-flight-schedule',()=>employees.get().employees);
 db.prepare("INSERT OR IGNORE INTO page_view_permissions(page,revision,roles,members,accounts) SELECT 'qa-flight-schedule',0,roles,'[]','[]' FROM page_view_permissions WHERE page='qa'").run();
 const dashboardPermissions=permissionPage(db,'has-pbb-dashboard',()=>employees.get().employees.filter(row=>!employeeAccounts.isHeadquarter(row)));
 const restrictedQa=row=>require('./restrictedQaAccess').qaEmployee(row);
 const qaStation=user=>{if(restrictedQa(profiles.linked(user)))return null;const row=profiles.linked(user);return !require('./serverOwners').isOwner(user)&&employeePositions.normalize(row?.position)==='Safety Advocate'?String(row.station||'').trim().toUpperCase():null;};
 // qaStation reads the full employee list; remember it briefly per signed-in user object so list filters
 // that check many records do not rebuild that list for every record.
 const qaStationCache=new WeakMap(),cachedQaStation=user=>{const hit=qaStationCache.get(user),at=Date.now();if(hit&&at-hit.at<2000)return hit.value;const value=qaStation(user);qaStationCache.set(user,{value,at});return value;};
 const qaStationAllows=(user,scope)=>{const station=cachedQaStation(user);return station===null||!!station&&station===String(scope?.station||'').trim().toUpperCase();};
 const qaViewer=user=>{
  const row=profiles.linked(user);
  return restrictedQa(row)||stationSafety(row)||require('./personalAccess').scopes(row,'qa.access')?.length>0||!require('./personalAccess').configured(row)&&qaPermissions.allows(user,row,globalDashboard(user)||employeePositions.normalize(row?.position)==='Quality Assurance Manager & Project Coordinator');
 };
 const flightViewer=user=>restrictedQa(profiles.linked(user))||flightPermissions.allows(user,profiles.linked(user),qaViewer(user));
 // Home station schedules follow the manager's saved station assignments, independently of QA page access.
 const homeManager=user=>{const row=profiles.linked(user);return !!row&&!row.accountDisabled&&!row.accountStatusPending&&['Regional Manager','General Manager','Interim General Manager'].includes(employeePositions.normalize(row.position));};
 const homeScheduleViewer=user=>homeManager(user)||flightViewer(user);
 const homeManagerScopes=user=>require('./roleAccountAccess').stationAccounts(profiles.linked(user),[...(employees.get().accounts||[]),...schedule().pairs])||[];

 const qaOperationScopes=user=>dashboard(user)?null:(require('./personalAccess').scopes(profiles.linked(user),'qa.operate')||[]).filter(scope=>qaStationAllows(user,scope));
 const qaOperator=user=>dashboard(user)||qaOperationScopes(user).length>0;
 // Accounts shown in QA is one shared list for every viewer; only the server owner may change it.
 const qaAccountsManager=user=>dashboard(user);
 // Only LAKE sets which PBB parts belong to LAX/OPS (LAKE, 2026-12-23), so not every server owner and not in employee preview.
 const opsDutyManager=user=>dashboard(user)&&['lake@mu.com','lake.xia@hallmark-aviation.com'].includes(String(user.email||'').trim().toLowerCase())&&!user.previewEmployeeId;
 // Main OPS always; with OPS as 2nd or 3rd account, while LAX/OPS is the account chosen at the top of the page.
 const opsDashboard=req=>{const row=profiles.linked(req.hasUser);return !!row&&!row.accountDisabled&&(isOps(row)||opsSecondary(row)&&isOps(selectedHeader(req)||{}))&&['Business Manager','Supervisor'].includes(employeePositions.permissionRole(row.position));};
 const opsRecord=r=>{if(r.station!=='LAX')return false;const ids=new Set(employees.get().employees.filter(isOps).map(e=>e.id));return [r.createdBy,...Object.values(r.owners||{}),...Object.values(r.signatures||{}).map(s=>s.employeeId),...Object.values(r.evidence||{}).flatMap(items=>Object.values(items).map(e=>e.employeeId))].some(id=>id&&ids.has(id));};
 const dashboardViewer=req=>{
  const user=req.hasUser;
  const row=profiles.linked(user);
  return stationSafety(row)||!!row&&!employeeAccounts.isHeadquarter(row)&&(opsDashboard(req)||require('./personalAccess').scopes(row,'pbb.dashboard')?.length>0||!require('./personalAccess').configured(row)&&dashboardPermissions.allows(user,row,globalDashboard(user)||businessManager(user)));
 };
 function roleCheck(e,role,date=today(),gate){
  if(!['driver','spotter'].includes(role))fail('Select Driver or Spotter');
  if(role==='driver'&&!(gate===undefined?terminalLicense.any(e,date):terminalLicense.valid(terminalLicense.forGate(e,gate),date)))fail(terminalLicense.trainingStation(e.station)?'Training completion must be confirmed. Cannot drive PBB.':'A valid '+(gate!==undefined&&e.station==='LAX'?(terminalLicense.terminal(e.station,gate)||'recognized LAX gate')+' ':'')+'PBB ID and unexpired qualification are required. Cannot drive PBB.',403);

 }
 // Today's open checklists plus, for each flight, the checklists of its current schedule day (which can be yesterday or tomorrow near midnight).
 const list=e=>{const date=today(),pairs=operatingPairs();return db.prepare('SELECT data FROM has_pbb_records WHERE station=? AND account=? AND date IN (?,?,?) ORDER BY flight,bridge').all(e.station,e.account,opDates.shiftDate(date,-1),date,opDates.shiftDate(date,1)).map(x=>JSON.parse(x.data)).filter(r=>r.date===operationDate(r,pairs)||r.date===date&&!r.completedAt);};
 function authorized(req,id){const current=employee(req.hasUser,req.hasEmployee);if(!pbbAccess(current))fail('PBB access denied.',403);const r=get(id);if(!same(current,r))fail('This checklist belongs to another station/account.',403);return r;}
 function publish(r){for(const s of streams){try{const current=employee(s.user,s.scope);if(!same(current,s.scope)||!pbbAccess(current)){s.res.end();continue;}if(s.id?s.id===r.id:same(current,r))s.res.write(`event: state\ndata: ${JSON.stringify(s.id?r:list(current))}\n\n`);}catch{s.res.end();}}}
 const stamp=()=>store.now().toISOString();
 const gateState=e=>({gateLocks:gateLocks(e),serverTime:stamp(),gateEpoch,gateRevision});
 function publishGates(e){gateRevision++;const state=gateState(e);for(const s of streams){try{const current=employee(s.user,s.scope);if(!same(current,s.scope)||!pbbAccess(current)){s.res.end();continue;}if(same(current,e))s.res.write(`event: gates\ndata: ${JSON.stringify(state)}\n\n`);}catch{s.res.end();}}return state;}
 async function ensurePdf(record){
  // Flights an administrator backfilled after the checklist itself was lost have no checklist to print.
  if(record.backfill)fail('This flight was recorded by an administrator after the checklist was lost. No checklist PDF exists.',404);
  const fallback=!['tow-off','tow-in'].includes(record.movement)&&resolvePdfTime?await resolvePdfTime(record):null;
  const source=fallback||null,cached=pdfFiles.get(record);
  if(cached&&['time','field','cell','month','station','account'].every(key=>record.pdfDaTime?.[key]===source?.[key]))return cached;
  const pdf=await buildPdf(fallback?{...record,blockTime:fallback.time,pdfDaTime:fallback}:record);
  const latest=get(record.id);
  if(!latest.completedAt||(latest.resetToken||'')!==(record.resetToken||'')||!pdfAvailable(latest,store.now()))throw Error('Checklist changed before PDF generation.');
  latest.pdfDaTime=source;put(latest);pdfFiles.set(latest,pdf);return pdf;
 }
 async function deliver(id){
  const initial=get(id),generation=initial.resetToken||'',jobKey=id+':'+generation;
  if(!pdfAvailable(initial,store.now()))return;
  if(jobs.has(jobKey))return jobs.get(jobKey);
  const current=()=>{const r=get(id);return (r.resetToken||'')===generation&&!!r.completedAt&&pdfAvailable(r,store.now());};
  const job=(async()=>{
   let r=get(id);const notifyDiscord=r.station==='LAX'&&r.account==='MU'&&!!client;if(!r.completedAt||r.delivery.status==='ready'&&(!notifyDiscord||r.discordDelivery?.status==='sent'))return;let pdf;
   try{
    pdf=await ensurePdf(r);if(!current())return;r.pdfDaTime=get(id).pdfDaTime;
    r.delivery={status:'ready'};
   }catch(e){r.delivery={status:'failed',error:e.message};}
   if(!current())return;
   // PDFs stay in the local database; successful Discord notifications are never resent.
   if(notifyDiscord&&r.discordDelivery?.status!=='sent'){
    r.discordDelivery={status:'pending'};put(r);
    try{
     if(!pdf)throw Error('PDF is still generating. Retry delivery.');
     const channel=await client.channels.fetch('1559561919826890852');if(!current())return;
     if(!channel?.isTextBased())throw Error('Discord channel is unavailable');
     const line=value=>String(value??'').replace(/\s+/g,' ').trim();
     const content=[`Jet Bridge ${line(r.movement||r.type).toUpperCase()} | ${line(r.flightNo)} | ${line(r.date)} |`,`Gate ${line(r.gate)} | ${line(r.bridge)}`,`Driver: ${line(r.signatures.driver.name)} ✓`,`Spotter: ${line(r.signatures.spotter.name)} ✓`].join('\n');
     const sent=await channel.send({content,files:[{attachment:pdf,name:require('../public/download-filename')(r.movement||r.type,r)}],allowedMentions:{parse:[]},nonce:crypto.createHash('sha256').update('has-pbb:'+id+':'+generation).digest('hex').slice(0,24),enforceNonce:true});
     if(!current())return;r.discordDelivery={status:'sent',messageId:sent.id,channelId:'1559561919826890852'};
    }catch(error){r.discordDelivery={status:'failed',error:error.message};}
   }
   if(!current())return;
   r.daTimeSync=get(id).daTimeSync;r.revision++;put(r);publish(r);
  })().finally(()=>jobs.delete(jobKey));jobs.set(jobKey,job);return job;
 }
 // Checklists are never deleted automatically, signed or not (2026-12-21): an unsigned one stays listed as "Not signed" and can still be signed that day.
 // Rejected PBB write requests and their reasons, so a failed save can be traced afterwards. Kept 180 days; no photos or signatures.
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_rejections(id INTEGER PRIMARY KEY,at TEXT NOT NULL,method TEXT NOT NULL,path TEXT NOT NULL,record_id TEXT,station TEXT,account TEXT,flight TEXT,employee_id TEXT,employee_name TEXT,role TEXT,action TEXT,item_id TEXT,status INTEGER NOT NULL,error TEXT NOT NULL)');
 db.exec('CREATE INDEX IF NOT EXISTS has_pbb_rejections_at ON has_pbb_rejections(at)');
 let rejectionCleanup=0;
 function logRejection(req,status,message){
  if(['GET','HEAD','OPTIONS'].includes(req.method))return;
  try{
   const b=req.body&&typeof req.body==='object'?req.body:{},clip=(v,n=200)=>v===undefined||v===null||v===''?null:String(v).slice(0,n),url=String(req.originalUrl||'').split('?')[0];
   const recordId=(url.match(/\/records\/([0-9a-f-]{36})/)||[])[1]||null;
   let r=null;if(recordId)try{r=get(recordId);}catch{}
   const e=req.hasEmployee||null;
   db.prepare('INSERT INTO has_pbb_rejections(at,method,path,record_id,station,account,flight,employee_id,employee_name,role,action,item_id,status,error) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(stamp(),req.method,clip(url,300),recordId,clip(r?.station||e?.station||req.query?.station,20),clip(r?.account||e?.account||req.query?.account,20),clip(r?[r.flightNo,r.movement||r.type,r.date,r.gate&&'Gate '+r.gate,r.bridge].filter(Boolean).join(' '):[b.flightNo,b.movement||b.type,b.gate&&'Gate '+b.gate,b.bridge].filter(Boolean).join(' '),120),clip(e?.id,80),clip(e?.name,120),clip(b.role,20),clip(b.action,40),clip(b.itemId,80),status,clip(message,500)||'');
   if(store.now().getTime()-rejectionCleanup>86400000){rejectionCleanup=store.now().getTime();db.prepare('DELETE FROM has_pbb_rejections WHERE at<?').run(new Date(rejectionCleanup-180*86400000).toISOString());}
   console.warn('PBB rejected:',status,req.method,url,clip(message,200));
  }catch(error){console.error('PBB rejection log:',error.message);}
 }
 pruneExpiredPdfs(db,store.now());
 let cleanupTicks=0;const prunePdfFiles=()=>{try{pdfFiles.prune(r=>!!(r.completedAt||spotterSubmittedAt(r))&&pdfAvailable(r,store.now()));}catch(error){console.error('PBB PDF file cleanup:',error.message);}};prunePdfFiles();
 const cleanupTimer=setInterval(()=>{pruneExpiredPdfs(db,store.now());if(++cleanupTicks%20===0)prunePdfFiles();},30000);cleanupTimer.unref();
 app.use('/has-pbb-api',async(req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  try{
   req.hasUser=await authenticate(req);
   const user=req.hasUser;
   if(req.path.startsWith('/dashboard')){
    const read=req.method==='GET';
    if((read&&['/dashboard/qa-access','/dashboard/access'].includes(req.path))||['/dashboard/qa-permissions','/dashboard/qa-flight-schedule-permissions','/dashboard/page-permissions'].includes(req.path))return next();
    const report=read&&(req.path==='/dashboard'||/^\/dashboard\/records\/[^/]+\/pdf$/.test(req.path));
    req.pbbQa=report&&req.query.qa==='1';
    const allowed=req.path.startsWith('/dashboard/home-flight-schedule')?homeScheduleViewer(user):req.path.startsWith('/dashboard/qa-flight-schedule')?flightViewer(user):req.path==='/dashboard/qa-accounts'?qaAccountsManager(user):req.path==='/dashboard/ops-duty'?opsDutyManager(user):req.pbbQa?qaViewer(user):report?dashboardViewer(req):dashboard(user)||req.path==='/dashboard/config'&&configEditor(user)||['/dashboard/flight-days','/dashboard/flight-off','/dashboard/flight-extra','/dashboard/flight-aircraft'].includes(req.path)&&!!profiles.linked(user);
    if(!allowed)fail('Dashboard access denied.',403);
   }else {
    const explicitScope=req.query.station!==undefined||req.query.account!==undefined?req.query:selectedHeader(req);
    req.hasEmployee=employee(user,explicitScope);
    if(!pbbAccess(req.hasEmployee))fail('PBB access denied.',403);
    if(req.method==='POST'&&(isOps(req.hasEmployee)||isOps(profiles.linked(user)||{})&&!explicitScope))fail('Select the account receiving this Jet Bridge report before continuing.',400);
   }
   next();
  }catch(e){logRejection(req,e.status||401,e.message);res.status(e.status||401).json({error:e.message});}
 });
 const route=fn=>async(req,res)=>{try{await fn(req,res);}catch(e){logRejection(req,e.status||500,e.message);res.status(e.status||500).json({error:e.message});}};
 qaPermissions.register(app,'/has-pbb-api/dashboard/qa-permissions',req=>req.hasUser);
 app.use('/has-pbb-api/dashboard/qa-flight-schedule-permissions',(req,res,next)=>{if(req.method==='POST')res.once('finish',()=>{if(res.statusCode===200)publishFlightSchedule();});next();});
 flightPermissions.register(app,'/has-pbb-api/dashboard/qa-flight-schedule-permissions',req=>req.hasUser);
 dashboardPermissions.register(app,'/has-pbb-api/dashboard/page-permissions',req=>req.hasUser);
 app.get('/has-pbb-api/dashboard/access',route((req,res)=>res.json({canAccess:dashboardViewer(req)})));
 app.get('/has-pbb-api/dashboard/qa-accounts',route((req,res)=>res.json({...qaAccountPolicy(),hidden:qaAccountPolicy().hidden.filter(scope=>!qaOperationScopes(req.hasUser)||qaOperationScopes(req.hasUser).some(value=>same(value,scope))),accounts:qaAccountOptions().filter(scope=>!qaOperationScopes(req.hasUser)||qaOperationScopes(req.hasUser).some(value=>same(value,scope)))})));
 app.post('/has-pbb-api/dashboard/qa-accounts',route((req,res)=>res.json(saveQaAccounts(req.body,qaOperationScopes(req.hasUser)))));
 const refreshAccounts=(user,home=false)=>{
  if(restrictedQa(profiles.linked(user)))return [];
  const all=schedule().pairs.map(p=>({station:p.station,account:p.account}));
  if(dashboard(user))return all;
  if(home&&homeManager(user))return homeManagerScopes(user);
  const operational=qaOperationScopes(user)||all;
  const editable=configEditor(user)?(require('./personalAccess').configured(profiles.linked(user))?require('./personalAccess').scopes(profiles.linked(user),'pbb.configure')||[]:ownAccounts(profiles.linked(user))):[];
  return [...operational,...editable].filter(scope=>qaStationAllows(user,scope));
 };
 const flightScheduleView=(user,query={},home=false)=>{
  const row=profiles.linked(user),personal=require('./personalAccess'),scopes=restrictedQa(row)?null:home&&homeManager(user)?homeManagerScopes(user):personal.scopes(row,'qa.flightSchedule');
  const visible=scope=>!!scope.account&&!employeeAccounts.isHeadquarter(scope)&&qaStationAllows(user,scope)&&(!scopes||scopes.some(allowed=>same(allowed,scope)));
  const selected=String(query.station||'').trim().toUpperCase();
  if(selected&&!qaStationAllows(user,{station:selected}))fail('QA access is limited to your station.',403);
  const knownAccounts=restrictedQa(row)?qaAccountOptions():(employees.get().accounts||[]);
  const savedSchedule=schedule(),pairs=savedSchedule.pairs.filter(visible),stations=[...new Set([...pairs,...knownAccounts].filter(visible).map(scope=>scope.station))].sort((a,b)=>a.localeCompare(b));
  if(selected&&!stations.includes(selected))fail('Flight Schedule station access denied.',403);
  const clock=require('./flightScheduleTime');
  const flights=pairs.filter(pair=>!selected||pair.station===selected).flatMap(pair=>['inbound','outbound'].filter(name=>pair[name]?.flightNo).map(name=>({station:pair.station,account:pair.account,type:name==='inbound'?'arrival':'departure',flightNo:pair[name].flightNo,aircraftType:pair[name].aircraftType||'',time:clock.scheduledTime(pair[name],new Intl.DateTimeFormat('en-CA',{timeZone:clock.zones[pair.station]||'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(store.now()),pair.station),days:pair[name].days}))).sort((a,b)=>a.station.localeCompare(b.station)||a.account.localeCompare(b.account)||a.flightNo.localeCompare(b.flightNo));
  const configured=new Set(pairs.filter(pair=>pair.inbound?.flightNo||pair.outbound?.flightNo).map(employeeAccounts.key));
  // CBS and OPS are not airlines, so they never need a flight configuration.
  const noFlights=new Set(['CBS','OPS']);
  const unconfigured=[...new Map([...knownAccounts,...pairs].filter(visible).filter(scope=>!noFlights.has(String(scope.account||'').toUpperCase())).filter(scope=>!selected||scope.station===selected).filter(scope=>!configured.has(employeeAccounts.key(scope))).map(scope=>[employeeAccounts.key(scope),{station:scope.station,account:scope.account}])).values()].sort((a,b)=>a.station.localeCompare(b.station)||a.account.localeCompare(b.account));
  return {stations,flights,unconfigured,refreshAccounts:refreshAccounts(user,home).filter(visible),updatedAt:savedSchedule.updatedAt||null};
 };
 const scheduleRefresh=require('./flightScheduleRefresh').create({db,read:schedule,now:()=>store.now(),lookup:publicFlightLookup||require('./publicFlightLookup').lookup,publish:()=>publishFlightSchedule(),authorize:(user,query,home)=>{
  profiles.status(user);const row=profiles.linked(user);if(row?.accountDisabled||row?.accountStatusPending||!(home?homeScheduleViewer(user):flightViewer(user)))fail('Flight Schedule update access denied.',403);
  const station=String(query.station||'').trim().toUpperCase(),account=String(query.account||'').trim().toUpperCase();if(!station)fail('Select a station.');
  const view=flightScheduleView(user,{station},home),visible=new Set(view.flights.map(f=>f.station+'/'+f.account));
  const permitted=refreshAccounts(user,home).filter(a=>a.station===station&&(!account||a.account===account)&&visible.has(a.station+'/'+a.account));if(!permitted.length)fail('Flight Schedule update access denied.',403);return permitted;
 }});
 for(const name of ['qa-flight-schedule','home-flight-schedule']){
  app.post('/has-pbb-api/dashboard/'+name+'/refresh',route((req,res)=>res.status(202).json(scheduleRefresh.start(req.hasUser,req.body||{},name==='home-flight-schedule'))));
  app.get('/has-pbb-api/dashboard/'+name+'/refresh/:id',route((req,res)=>res.json(scheduleRefresh.status(req.hasUser,req.params.id,req.query,name==='home-flight-schedule'))));
 }
 app.get('/has-pbb-api/dashboard/qa-flight-schedule',route((req,res)=>res.json(flightScheduleView(req.hasUser,req.query))));
 app.get('/has-pbb-api/dashboard/home-flight-schedule',route((req,res)=>res.json(flightScheduleView(req.hasUser,req.query,true))));
 function sendFlightSchedule(sub){
  if(sub.res.writableEnded)return;
  try{
   profiles.status(sub.user);const linked=profiles.linked(sub.user);if(linked?.accountDisabled||linked?.accountStatusPending)throw Error('Employee access removed.');
   if(!(sub.home?homeScheduleViewer(sub.user):flightViewer(sub.user)))throw Error('Flight Schedule permission was removed.');
   const data=flightScheduleView(sub.user,{},sub.home),signature=JSON.stringify([data.stations,data.flights,data.unconfigured,data.refreshAccounts]);
   if(signature!==sub.signature){sub.signature=signature;sub.res.write(`event: schedule\ndata: ${JSON.stringify(data)}\n\n`);}
  }catch(error){sub.res.write('event: access-revoked\ndata: {}\n\n');sub.res.end();}
 }
 const publishFlightSchedule=()=>{for(const sub of flightStreams)sendFlightSchedule(sub);};
 app.get(['/has-pbb-api/dashboard/qa-flight-schedule/events','/has-pbb-api/dashboard/home-flight-schedule/events'],route((req,res)=>{
  res.status(200).set({'Content-Type':'text/event-stream','Cache-Control':'private, no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();
  const sub={user:req.hasUser,res,signature:null,home:req.path.includes('/home-flight-schedule/')};flightStreams.add(sub);sendFlightSchedule(sub);
  // Heartbeats keep the connection alive and recheck access/time-zone transitions without browser polling.
  const timer=setInterval(()=>{if(!res.writableEnded){sendFlightSchedule(sub);res.write(': keep-alive\n\n');}},30000);timer.unref();
  res.on('close',()=>{clearInterval(timer);flightStreams.delete(sub);});
 }));
 app.get('/has-pbb-api/dashboard/qa-access',route((req,res)=>res.json({canAccess:qaViewer(req.hasUser)||flightViewer(req.hasUser),canViewFlightSchedule:!!flightViewer(req.hasUser),canViewHomeFlightSchedule:!!homeScheduleViewer(req.hasUser),canView:qaViewer(req.hasUser),canOperate:qaOperator(req.hasUser)})));
 const configScopes=user=>opsPbb.manager(profiles.linked(user))?opsPbb.configAccounts(profiles.linked(user)):stationSafety(profiles.linked(user))?accounts(profiles.linked(user)):require('./personalAccess').scopes(profiles.linked(user),'pbb.configure')||(employeePositions.permissionRole(profiles.linked(user)?.position)==='Business Manager'?[employeeAccounts.scope(employee(user))]:ownAccounts(employee(user)));
 const requestedConfigScopes=(user,query={})=>{
  if(query.station===undefined&&query.account===undefined)return dashboard(user)?null:configScopes(user);
  if(dashboard(user)){
   const station=String(query.station||'').trim().toUpperCase(),account=String(query.account||'').trim().toUpperCase();
   if(!/^[A-Z0-9-]{2,20}$/.test(station)||!/^[A-Z0-9-]{1,20}$/.test(account))fail('Select a station and account.',400);
   return [{station,account}];
  }
  const selected=employeeAccounts.scope(employee(user,query));
  if(!configScopes(user).some(scope=>same(scope,selected)))fail('You can only configure your own station and accounts.',403);
  return [selected];
 };
 const aircraftName=value=>{const name=String(value??'').trim().replace(/\s+/g,' ').toUpperCase();if(name.length>40||!/^[A-Z0-9 /().,+-]*$/.test(name))fail('Enter an aircraft type up to 40 characters (for example B777-300ER or A350-900).');return name;};
 const configView=(user,data=schedule(),query)=>{const scopes=requestedConfigScopes(user,query),pairs=data.pairs.map(pair=>{const {opsArrivalSpotter,towMovements,...clean}=pair;return {...clean,...Object.fromEntries(['inbound','outbound'].map(name=>[name,{...clean[name],time:require('./flightScheduleTime').scheduledTime(clean[name],today(),clean.station)}]))};});const season=require('./flightScheduleTime').season(store.now());const aircraftTypes=require('./flightAircraftTypes');return scopes?{...data,season,aircraftTypes,scopes,pairs:pairs.filter(pair=>scopes.some(scope=>same(scope,pair)))}:{...data,season,aircraftTypes,pairs};};
 app.get('/has-pbb-api/dashboard/config',route((req,res)=>res.json(configView(req.hasUser,schedule(),req.query))));
 const saveSchedule=db.transaction((body,user)=>{const current=schedule();if(body.revision!==current.revision)fail('Schedule changed. Reload Config before saving.',409);if(!Array.isArray(body.pairs)||body.pairs.length>200)fail('Enter up to 200 flight pairs.');const inbound=new Set(),outbound=new Set(),ids=new Set();
  const pairs=body.pairs.map(row=>{const station=String(row.station||'').trim().toUpperCase(),account=String(row.account||'').trim().toUpperCase(),id=String(row.id||crypto.randomUUID());if(!/^[A-Z0-9-]{2,20}$/.test(station)||!/^[A-Z0-9-]{1,20}$/.test(account)||!/^[a-zA-Z0-9-]{1,80}$/.test(id)||ids.has(id))fail('Check stations, accounts and unique flight pairs.');ids.add(id);
   const leg=(value,seen)=>{const typed=String(value?.flightNo||'').replace(/\s+/g,'').toUpperCase(),suffix=typed.match(/\(([AD])\)$/),direction=seen===inbound?'A':'D';if(suffix&&suffix[1]!==direction)fail('Use ('+direction+') for this '+(direction==='A'?'Arrival':'Departure')+' flight.');const flightNo=typed.replace(/\([AD]\)$/,''),days=value?.days??[];if(!flightNo&&Array.isArray(days)&&!days.length)return {flightNo:'',days:[]};if(!/^[A-Z0-9]{2,3}\d{1,4}$/.test(flightNo)||!Array.isArray(days)||!days.length||days.length>7||new Set(days).size!==days.length||days.some(n=>!Number.isInteger(n)||n<1||n>7))fail('Each scheduled Arrival or Departure needs a flight number and at least one operating day.');const previous=current.pairs.find(saved=>saved.id===id&&saved.station===station&&saved.account===account)?.[direction==='A'?'inbound':'outbound'];const aircraftType=aircraftName(Object.hasOwn(value||{},'aircraftType')?value.aircraftType??'':previous?.flightNo===flightNo?previous.aircraftType||'':'');const key=[station,account,flightNo].join('/');if(seen.has(key))fail('Duplicate '+(seen===inbound?'Arrival (A)':'Departure (D)')+' flight in this station/account.');seen.add(key);return {flightNo,days:[...days].sort((a,b)=>a-b),...(aircraftType?{aircraftType}:{}),...(Object.hasOwn(value||{},'time')?require('./flightScheduleTime').fromLocal(value.time,today(),station):{standardTime:require('./flightScheduleTime').normalize(value?.standardTime),daylightTime:require('./flightScheduleTime').normalize(value?.daylightTime||require('./flightScheduleTime').summerDefault(value?.standardTime,station))})};};const arrival=leg(row.inbound,inbound),departure=leg(row.outbound,outbound);if(!arrival.flightNo&&!departure.flightNo)fail('Enter at least one Arrival or Departure flight.');return {id,station,account,inbound:arrival,outbound:departure};
  });const confirmations={...(current.confirmations||{})};if(body.confirmSeason){const season=require('./flightScheduleTime').season(store.now());if(body.confirmSeason!==season.id)fail('Season changed. Reload before confirming.',409);for(const pair of body.confirmScopes||body.pairs)confirmations[pair.station+'/'+pair.account]={season:season.id,at:stamp(),by:user.email};}const next={revision:current.revision+1,pairs,confirmations,updatedAt:stamp(),updatedBy:user.email};db.prepare('UPDATE has_pbb_schedule SET data=? WHERE singleton=1').run(JSON.stringify(next));return next;
 });
 const saveScopedSchedule=db.transaction((body,user,query)=>{
  const scopes=requestedConfigScopes(user,query);
  if(!scopes)return saveSchedule({...body,confirmScopes:body.pairs},user);
  if(!dashboard(user)&&!configEditor(user))fail('Config access denied.',403);
  const current=schedule();if(!Array.isArray(body.pairs))fail('Enter flight pairs.');
  const own=pair=>scopes.some(scope=>same(scope,employeeAccounts.scope(pair)));
  if(body.pairs.some(pair=>!own(pair)||current.pairs.some(old=>old.id===pair.id&&!own(old))))fail('You can only configure your own station and accounts.',403);
  const saved=saveSchedule({...body,confirmScopes:body.pairs,pairs:[...current.pairs.filter(pair=>!own(pair)),...body.pairs]},user);return configView(user,saved,query);
 });
 app.post('/has-pbb-api/dashboard/config',route((req,res)=>{
  const saved=saveScopedSchedule(req.body,req.hasUser,req.query);
  for(const row of db.prepare('SELECT data FROM has_pbb_records WHERE date=?').all(today())){
   const r=JSON.parse(row.data);
   if(!r.completedAt&&req.body.pairs.some(pair=>same(employeeAccounts.scope(pair),r)&&pair.inbound?.flightNo===r.flightNo)&&opsArrival(r)&&r.signatures.spotter?.source!=='configured-ops-arrival'){
    applyOpsArrival(r);r.revision++;r.updatedAt=stamp();put(r);publish(r);
   }
  }
  publishFlightSchedule();
  res.json(saved);
 }));
 app.get('/has-pbb-api/context',route((req,res)=>{const e=req.hasEmployee,linked=profiles.linked(req.hasUser),position=employeePositions.normalize(linked?.position),adminView=require('./personalAccess').permitted(e,'admin.access',require('./employees').ADMIN_EMAILS.has(String(req.hasUser.email||'').toLowerCase())||position==='Business Manager'&&same(e,linked)||position==='Supervisor'&&employeeAccounts.belongs(linked,e),e);res.json({canViewEmployees:opsPbb.manager(linked)||!!adminView,allAccountAccess:isOps(profiles.linked(req.hasUser)),accounts:accounts(profiles.linked(req.hasUser)),recentSpotter:history.list(e.id,{role:'spotter',limit:3}).entries,employee:{id:e.id,name:e.name,nickname:e.nickname||'',displayName:String(e.nickname||'').trim()||e.name,station:e.station,account:e.account,pbbId:e.pbbId||'',pbbExpiry:e.pbbExpiry||'',pbbMscId:e.pbbMscId||'',pbbMscExpiry:e.pbbMscExpiry||'',driver:terminalLicense.any(e,today()),spotter:true},date:today(),dashboard:dashboardViewer(req),stationSafety:stationSafety(linked),canConfigure:opsPbb.canConfigure(linked,e)||dashboard(req.hasUser)||configEditor(req.hasUser)&&(!opsSecondary(linked)||ownAccounts(linked).some(scope=>same(scope,e)))&&(employeePositions.normalize(profiles.linked(req.hasUser)?.position)!=='Business Manager'||same(e,employeeAccounts.scope(profiles.linked(req.hasUser)))),canModifyFlights:flightMarker(req.hasUser,e),canManageFlights:e.position==='Manager',defaultFlights:defaultFlights(e),flightSchedule:staffSchedule(e),...gateState(e)});}));
 app.post('/has-pbb-api/gate',route((req,res)=>{
  const e=req.hasEmployee;roleCheck(e,req.body.role);const flightNo=String(req.body.flightNo||'').trim().toUpperCase(),gate=String(req.body.gate||'').trim().toUpperCase();
  if(!/^[A-Z0-9]{2,3}\d{1,4}$/.test(flightNo)||! /^[A-Z0-9-]{1,20}$/.test(gate))fail('Confirm flight and gate number.');
  roleCheck(e,req.body.role,today(),gate);
  const existing=gateLocks(e).find(g=>g.flightNo===flightNo);if(existing&&!sameGate(existing.gate,gate))fail('Gate number is locked. Clear gate number before changing it.',409);
  const lock=existing||{flightNo,gate,confirmedAt:stamp(),expiresAt:new Date(store.now().getTime()+GATE_LOCK_HOURS*60*60*1000).toISOString()};
  if(!existing)db.prepare('INSERT INTO has_pbb_gates(station,account,flight,data,expires) VALUES(?,?,?,?,?)').run(e.station,e.account,flightNo,JSON.stringify(lock),lock.expiresAt);
  res.json(publishGates(e));
 }));
 app.post('/has-pbb-api/gate/clear',route((req,res)=>{
  const e=req.hasEmployee;db.prepare('DELETE FROM has_pbb_gates WHERE station=? AND account=? AND flight=?').run(e.station,e.account,String(req.body.flightNo||'').trim().toUpperCase());res.json(publishGates(e));
 }));
 app.get('/has-pbb-api/flights',route((req,res)=>res.json(defaultFlights(req.hasEmployee))));
 app.post('/has-pbb-api/flights',route((req,res)=>{
  const e=req.hasEmployee;requireManager(e);const flight=String(req.body.flightNo||'').trim().toUpperCase();
  if(!/^[A-Z0-9]{2,3}\d{1,4}$/.test(flight))fail('Enter a valid flight number.');
  db.prepare('INSERT OR IGNORE INTO has_pbb_flights(station,account,flight,created_by,created_at) VALUES(?,?,?,?,?)').run(e.station,e.account,flight,e.id,stamp());res.json(defaultFlights(e));
 }));
 app.post('/has-pbb-api/flights/:flightNo/delete',route((req,res)=>{
  const e=req.hasEmployee;requireManager(e);db.prepare('DELETE FROM has_pbb_flights WHERE station=? AND account=? AND flight=?').run(e.station,e.account,String(req.params.flightNo).toUpperCase());res.json(defaultFlights(e));
 }));
 app.get('/has-pbb-api/records',route((req,res)=>res.json(list(req.hasEmployee))));
 function opsArrival(r){return r.account!=='EK'&&r.station==='LAX'&&r.type==='arrival'&&schedule().pairs.some(p=>same(p,r)&&p.inbound.flightNo===r.flightNo&&p.opsArrivalSpotter);}
 function requireManualRole(r,role){if(role==='spotter'&&opsArrival(r))fail('Arrival Spotter is completed and locked by LAX/OPS configuration.',403);}
 function applyOpsArrival(r){
  const pair=schedule().pairs.find(p=>p.station===r.station&&p.account===r.account&&p.inbound.flightNo===r.flightNo);
  if(r.account==='EK'||r.station!=='LAX'||r.type!=='arrival'||!pair?.opsArrivalSpotter)return r;
  for(const item of items.filter(x=>items.applies(x,r)&&(x.type||'arrival')==='arrival'&&x.role==='spotter'))for(const id of [item.id,...(item.linkedAnswers||[])])r.answers.spotter[id]=true;
  r.ready.spotter=true;r.owners.spotter='has-ops-ramp';
  r.signatures.spotter={employeeId:'has-ops-ramp',name:'HAS OPS RAMP',strokes:[],typedSignature:'HAS OPS RAMP',at:stamp(),source:'configured-ops-arrival',configuredBy:schedule().updatedBy};
  return r;
 }
 // One employee per role. Whoever opens a role last takes it over and the earlier person is moved out.
 // Only the same role is replaced: a Spotter never displaces the Driver, a Driver never displaces the Spotter, and one person never holds both.
 const claimRole=db.transaction((id,e,role)=>{
  const r=get(id);
  if(r.completedAt||r.signatures[role]||r.owners[role]===e.id||Object.entries(r.owners).some(([k,v])=>k!==role&&v===e.id))return r;
  if(r.date!==today()&&r.date!==operationDate(r))return r;
  const from=r.owners[role];
  if(from){(r.takeovers||=[]).push({role,from,to:e.id,toName:e.name,at:stamp()});if(!r.movingAt||role==='spotter')r.ready[role]=null;}
  r.owners[role]=e.id;r.updatedAt=stamp();r.revision++;return put(r);
 });
 // Carries one role's work into a restarted checklist. The kept role stays on its earlier run token, so its history entry is not written twice.
 function keepRole(r,previous,kept,token){
  r.roleTokens={driver:token,spotter:token,[kept]:roleToken(previous,kept)};
  for(const field of ['answers','ready','owners','signatures'])if(previous[field]?.[kept]!==undefined)r[field][kept]=previous[field][kept];
  if(previous.evidence?.[kept])r.evidence={[kept]:previous.evidence[kept]};
  const takeovers=(previous.takeovers||[]).filter(t=>t.role===kept);if(takeovers.length)r.takeovers=takeovers;
  if(kept==='driver')for(const field of ['movingAt','dockedAt','driverQualification','finalConfirmation','blockTime','daTimeSync','pdfDaTime'])if(previous[field]!==undefined)r[field]=previous[field];
 }
 app.post('/has-pbb-api/records',route((req,res)=>{
  const e=req.hasEmployee;roleCheck(e,req.body.role);
  const movement=req.body.movement||req.body.type||'arrival';if(!['arrival','tow-off','tow-in','departure'].includes(movement))fail('Invalid operation');const type=movement==='tow-off'||movement==='departure'?'departure':'arrival',flightNo=String(req.body.flightNo||'').trim().toUpperCase(),flightKey=movement==='arrival'?flightNo:flightNo+'|'+movement,gate=String(req.body.gate||'').trim().toUpperCase(),bridge=req.body.bridge;let date=today();
  if(!/^[A-Z0-9]{2,3}\d{1,4}$/.test(flightNo)||! /^[A-Z0-9-]{1,20}$/.test(gate)||!['L1','L2','L3'].includes(bridge))fail('Confirm flight, gate number and L1/L2/L3.');
  date=operationDate({station:e.station,account:e.account,flightNo,movement});
  // An unfinished checklist started earlier today for this flight and bridge stays on today.
  if(date!==today()){const open=db.prepare('SELECT data FROM has_pbb_records WHERE station=? AND account=? AND date=? AND flight=? AND bridge=?').get(e.station,e.account,today(),flightKey,bridge);if(open&&!JSON.parse(open.data).completedAt)date=today();}
  roleCheck(e,req.body.role,date,gate);
  requireManualRole({station:e.station,account:e.account,flightNo,type},req.body.role);
  const pair=staffSchedule(e).find(p=>p.inbound.flightNo===flightNo||p.outbound.flightNo===flightNo);
  if(movement==='tow-off'&&(!pair||pair.inbound.flightNo!==flightNo)||movement==='tow-in'&&(!pair||pair.outbound.flightNo!==flightNo))fail('Select the scheduled arrival flight for Tow Off or departure flight for Tow In.',403);
  const heldGate=gateLocks(e).find(g=>g.flightNo===flightNo);if(heldGate&&!sameGate(heldGate.gate,gate))fail('Gate number is locked. Clear gate number before changing it.',409);
  const create=db.transaction(()=>{const old=db.prepare('SELECT id FROM has_pbb_records WHERE station=? AND account=? AND date=? AND flight=? AND bridge=?').get(e.station,e.account,date,flightKey,bridge);if(old){const previous=get(old.id);if(sameGate(previous.gate,gate)){if(heldGate&&!previous.completedAt&&previous.gateConfirmedAt!==heldGate.confirmedAt){previous.gateConfirmedAt=heldGate.confirmedAt;previous.revision++;previous.updatedAt=stamp();put(previous);}if(!previous.completedAt&&opsArrival(previous)&&previous.signatures.spotter?.source!=='configured-ops-arrival'){applyOpsArrival(previous);previous.revision++;previous.updatedAt=stamp();put(previous);}return previous;}
    // Another gate restarts the checks, but never signed work: a completed or already signed section stays until it is reset.
    const role=req.body.role,other=role==='driver'?'spotter':'driver';
    if(previous.completedAt||previous.signatures[role])return previous;
    const keep=previous.signatures[other]&&previous.signatures[other].source!=='configured-ops-arrival'||other==='driver'&&previous.movingAt,token=crypto.randomUUID();
    const r={id:previous.id,station:e.station,account:e.account,date,flightNo,gate,bridge,type,movement,gateConfirmedAt:heldGate?.confirmedAt||null,revision:previous.revision+1,createdAt:keep?previous.createdAt:stamp(),updatedAt:stamp(),createdBy:keep?previous.createdBy:e.id,resetAt:stamp(),resetToken:token,answers:{driver:{},spotter:{}},ready:{driver:null,spotter:null},owners:{},signatures:{},delivery:{status:'pending'}};
    if(keep){keepRole(r,previous,other,token);r.gateChanges=[...(previous.gateChanges||[]),{from:previous.gate,to:gate,by:e.id,at:stamp()}];}
    if(!r.signatures.spotter)applyOpsArrival(r);db.prepare('UPDATE has_pbb_records SET data=?,pdf=NULL WHERE id=?').run(JSON.stringify(r),r.id);return r;}
   const r={id:crypto.randomUUID(),station:e.station,account:e.account,date,flightNo,gate,bridge,type,movement,gateConfirmedAt:heldGate?.confirmedAt||null,revision:1,createdAt:stamp(),updatedAt:stamp(),createdBy:e.id,answers:{driver:{},spotter:{}},ready:{driver:null,spotter:null},owners:{},signatures:{},delivery:{status:'pending'}};
   applyOpsArrival(r);db.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run(r.id,e.station,e.account,date,flightKey,bridge,JSON.stringify(r));return r;
  });let r=create();r=claimRole(r.id,e,req.body.role);publish(r);res.status(201).json(r);
 }));
 app.get('/has-pbb-api/records/:id',route((req,res)=>res.json(authorized(req,req.params.id))));
 // A role's reset clears only that role.
 const resetRecord=db.transaction(req=>{
  const previous=authorized(req,req.params.id),e=req.hasEmployee,role=req.body.role,kept=role==='driver'?'spotter':'driver';roleCheck(e,role);requireManualRole(previous,role);
  if(previous.date!==today()&&previous.date!==operationDate(previous))fail('This checklist is from a previous day.',409);
  if(req.body.revision!==previous.revision)fail('Checklist changed. Review the latest shared state before resetting.',409);
  const token=crypto.randomUUID(),r={id:previous.id,station:previous.station,account:previous.account,date:previous.date,flightNo:previous.flightNo,gate:previous.gate,bridge:previous.bridge,type:previous.type,movement:previous.movement||previous.type,gateConfirmedAt:previous.gateConfirmedAt||null,revision:previous.revision+1,createdAt:previous.createdAt,createdBy:previous.createdBy,updatedAt:stamp(),resetAt:stamp(),resetBy:e.id,resetToken:token,answers:{driver:{},spotter:{}},ready:{driver:null,spotter:null},owners:{},signatures:{},delivery:{status:'pending'}};
  keepRole(r,previous,kept,token);
  if(!r.signatures.spotter)applyOpsArrival(r);db.prepare('UPDATE has_pbb_records SET data=?,pdf=NULL WHERE id=?').run(JSON.stringify(r),r.id);return r;
 });
 app.post('/has-pbb-api/records/:id/reset',route((req,res)=>{const r=resetRecord(req);publish(r);res.json(r);}));
 const mutate=db.transaction((req)=>{
  const r=authorized(req,req.params.id),b=req.body,e=req.hasEmployee,role=b.role;roleCheck(e,role,today(),r.gate);requireManualRole(r,role);
  if(r.completedAt)fail('Submitted checklist is locked.',409);
  if(r.date!==today()&&r.date!==operationDate(r))fail('This checklist is from a previous day.',409);
  if(b.revision!==r.revision)fail('Checklist changed. Review the latest shared state.',409);
  if(r.owners[role]&&r.owners[role]!==e.id)fail('Another employee took over this role. You have left this checklist.',403);
  if(r.owners[role==='driver'?'spotter':'driver']===e.id)fail('Driver and Spotter must be different employees.',403);
  if(r.signatures[role]&&b.action!=='ready')fail('Your signed section is locked.',409);
  if(b.action==='answer'){
   const item=items.find(x=>items.applies(x,r)&&x.id===b.itemId&&x.role===role&&(x.type||'arrival')===r.type);if(!item||typeof b.value!=='boolean'&&!(b.value==='na'&&item.na))fail('Invalid checklist answer');
   if(item.phase==='after'&&!r.dockedAt||item.phase==='pre'&&r.movingAt&&role==='driver'||item.phase==='movement'&&(!r.movingAt||r.dockedAt))fail('This checklist phase is locked.',409);
   if(!b.value){if(!b.evidence||typeof b.evidence.reason!=='string'||!b.evidence.reason.trim()||b.evidence.reason.length>2000||!b.evidence.photo)fail('Photo and reason are required for a NO answer.');r.evidence||={};r.evidence[role]||={};if(b.evidence.reportId!==undefined&&!/^[a-zA-Z0-9-]{1,80}$/.test(b.evidence.reportId))fail('Invalid problem report.');r.evidence[role][item.id]={reportId:b.evidence.reportId||crypto.randomUUID(),reason:b.evidence.reason.trim(),photo:b.evidence.photo,employeeId:e.id,name:e.name,at:stamp()};}
   else if(r.evidence?.[role]?.[item.id])r.evidence[role][item.id].resolvedAt=stamp();
   for(const id of [item.id,...(item.linkedAnswers||[])])r.answers[role][id]=b.value;
   if(!b.value)problemMail.enqueue(r,role,item.id);
   if(item.phase==='pre'){r.ready[role]=null;delete r.signatures[role];}
  }else if(b.action==='ready'){
   if(r.movingAt&&role==='driver')fail('Movement has started. Ready state is locked.',409);
   if(typeof b.value!=='boolean')fail('Select Ready or Not ready');
   if(b.value&&items.some(x=>items.applies(x,r)&&(x.type||'arrival')===r.type&&x.role===role&&x.phase==='pre'&&!r.answers[role][x.id]))fail('Complete pre-movement checks first.');
   r.ready[role]=b.value;delete r.signatures[role];
  }else if(b.action==='move'){
   // Driver and Spotter work independently: the Driver does not wait for the Spotter's Ready.
   if(role!=='driver'||r.movingAt||r.ready.driver!==true)fail('Confirm Driver readiness first.',409);
   r.movingAt=stamp();r.driverQualification=terminalLicense.forGate(e,r.gate);
  }else if(b.action==='dock'){
   if(role!=='driver'||!r.movingAt||r.dockedAt)fail('Start movement first.',409);
   if(r.type!=='departure'&&r.answers.driver.floor!==true)fail('Confirm the bridge floor position before completing docking.',409);r.dockedAt=stamp();
  }else if(b.action==='sign'){
   if(items.some(x=>items.applies(x,r)&&(x.type||'arrival')===r.type&&x.role===role&&(role==='driver'||x.phase==='pre')&&!r.answers[role][x.id])||r.ready[role]!==true||role==='driver'&&!r.dockedAt)fail('Complete your checks before signing.');
   const strokes=b.strokes;if(!Array.isArray(strokes)||!strokes.length||strokes.length>100||strokes.some(s=>!Array.isArray(s)||s.length<2)||strokes.flat().length>10000||strokes.flat().some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>!Number.isFinite(n)||n<0||n>1)))fail('Handwritten signature required.');
   if(role==='driver'){
    const blockTime=b.blockTime===undefined?'':b.blockTime;
    if(blockTime!==''&&!require('../public/has-pbb-time').valid(blockTime))fail('Enter a valid '+(r.type==='departure'?'Push Back Time':'Block Time')+' in HH:MM format.');
    if(r.type==='departure'&&b.finalConfirmed!==true)fail('Confirm all required departure checks before signing.');
    if(r.type==='departure')r.finalConfirmation={confirmed:true,employeeId:e.id,name:e.name,at:stamp()};
    r.blockTime=blockTime;if(!movementIsTow(r)&&blockTime&&require('./reportApplicability').dailyActivityApplies(r))r.daTimeSync={status:'pending'};else delete r.daTimeSync;
   }
   r.signatures[role]={employeeId:e.id,name:e.name,uid:req.hasUser.uid,strokes,at:stamp(),...(role==='driver'?{pbbId:terminalLicense.forGate(e,r.gate).id,pbbExpiry:terminalLicense.forGate(e,r.gate).expiry,pbbTerminal:terminalLicense.forGate(e,r.gate).terminal}:{})};
   if(r.signatures.driver&&r.signatures.spotter){r.completedAt=stamp();if(r.station==='LAX'&&r.account==='MU')r.discordDelivery={status:'pending'};}
  }else fail('Unknown action');
  r.owners[role]=e.id;r.updatedAt=stamp();r.revision++;return put(r);
 });
 app.post('/has-pbb-api/records/:id',route(async(req,res)=>{if(req.body.action==='answer'&&req.body.value===false){authorized(req,req.params.id);const photo=req.body.evidence?.photo;if(typeof photo!=='string'||photo.length>1400000||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo))fail('A valid problem photo is required.');try{const bytes=await require('sharp')(Buffer.from(photo.split(',')[1],'base64'),{limitInputPixels:16000000}).rotate().resize({width:1280,height:1280,fit:'inside',withoutEnlargement:true}).jpeg({quality:78}).toBuffer();if(bytes.length>1024*1024)fail('Photo is too large.');req.body.evidence.photo='data:image/jpeg;base64,'+bytes.toString('base64');}catch{fail('Choose a valid problem photo.');}}let r=mutate(req);publish(r);if(req.body.action==='sign'&&req.body.role==='driver'){await syncTime(r.id);r=get(r.id);}res.json(r);if(req.body.action==='answer'&&req.body.value===false)void problemMail.tick().catch(()=>{});if(r.completedAt)void deliver(r.id);}));
 app.post('/has-pbb-api/records/:id/retry',route((req,res)=>{const r=authorized(req,req.params.id);if(!r.completedAt)fail('Checklist is not submitted.',409);void deliver(r.id);res.status(202).json(r);}));
 const sendPdf=async(req,res,r,authorize)=>{
  if(r.backfill)fail('This flight was recorded by an administrator after the checklist was lost. No checklist PDF exists.',404);
  if(!r.completedAt&&(spotterSubmittedAt(r)||driverSubmittedAt(r))){
   const pdfScope=spotterSubmittedAt(r)?'spotter':'driver';
   if(!pdfAvailable(r,store.now()))fail('This PDF has expired after 90 days.',410);
   // Partial downloads are generated from the one signed section (Spotter or Driver), never cached as the full PDF.
   const pdf=await buildPdf({...r,pdfScope}),latest=authorize();
   if(latest.revision!==r.revision||(latest.resetToken||'')!==(r.resetToken||''))fail('Checklist changed. Reload before downloading.',409);
   if(!pdfAvailable(latest,store.now()))fail('This PDF has expired after 90 days.',410);
   return res.type('pdf').set('Cache-Control','no-store').set('Content-Disposition',require('../public/download-filename').disposition(latest.movement||latest.type,latest)).send(pdf);
  }
  if(r.completedAt&&!pdfAvailable(r,store.now()))fail('PDF downloads are retained for 90 days after checklist completion. This file has expired.',410);
  if(!r.completedAt)fail('Checklist is not submitted.',409);const generation=r.resetToken||'';
  if(!pdfFiles.get(r))await deliver(r.id);
  const latest=authorize();if(!latest.completedAt||(latest.resetToken||'')!==generation)fail('Checklist changed. Reload before downloading.',409);
  if(!pdfAvailable(latest,store.now())){pdfFiles.clear(latest);fail('This PDF has expired after 90 days.',410);}
  let pdf=pdfFiles.get(latest);if(!pdf){try{pdf=await ensurePdf(latest);}catch{}}if(!pdf)fail('PDF is not ready. Please retry.',409);
  res.type('pdf').set('Content-Disposition',require('../public/download-filename').disposition(latest.movement||latest.type,latest)).send(pdf);
 };
 app.get('/has-pbb-api/records/:id/pdf',route((req,res)=>sendPdf(req,res,authorized(req,req.params.id),()=>authorized(req,req.params.id))));
 app.get('/has-pbb-api/dashboard/records/:id/pdf',route((req,res)=>{
  const authorize=()=>{const r=get(req.params.id),safety=stationSafety(profiles.linked(req.hasUser));if((req.pbbQa||safety)&&!qaStationAllows(req.hasUser,r))fail('QA access is limited to your station.',403);if(!(req.pbbQa?qaViewer(req.hasUser):dashboardViewer(req)))fail('Dashboard access denied.',403);if(!safety&&!(req.pbbQa&&restrictedQa(profiles.linked(req.hasUser)))&&(req.pbbQa||!opsDashboard(req))&&!require('./personalAccess').permitted(profiles.linked(req.hasUser),req.pbbQa?'qa.access':'pbb.dashboard',true,r)&&!(req.pbbQa&&opsDuty.roles(r).length&&require('./personalAccess').permitted(profiles.linked(req.hasUser),'qa.access',true,opsDuty.OPS)))fail('PDF account access denied.',403);if(!req.pbbQa&&opsDashboard(req)){if(!opsRecord(r)&&!opsDuty.roles(r).length)fail('This checklist has no LAX/OPS employee participation.',403);return r;}if(employeeAccounts.isHeadquarter(r)||!req.pbbQa&&!safety&&!stationManager(profiles.linked(req.hasUser))&&!same(employeeAccounts.scope(employee(req.hasUser,selectedHeader(req),ownAccounts)),r))fail('You can only download your Main Account PDFs.',403);return r;};
  return sendPdf(req,res,authorize(),authorize);
 }));
 app.get('/has-pbb-api/stream',route((req,res)=>{
  const id=String(req.query.id||'');if(id)authorized(req,id);
  res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();
  const sub={res,id,user:req.hasUser,scope:req.hasEmployee};streams.add(sub);res.write(`event: state\ndata: ${JSON.stringify(id?get(id):list(req.hasEmployee))}\n\n`);
  res.write(`event: gates\ndata: ${JSON.stringify(gateState(req.hasEmployee))}\n\n`);
  const timer=setInterval(()=>{try{const current=employee(sub.user,sub.scope);if(!same(current,sub.scope)||!pbbAccess(current))return res.end();res.write(': keep-alive\n\n');}catch{res.end();}},15000);timer.unref();res.on('close',()=>{clearInterval(timer);streams.delete(sub);});
 }));
 // Changing flights by day is the Modify Flights permission: Supervisors and every higher station title have it by default (2026-12-25).
 // LAX/OPS covers every LAX airline, so there the default stays with the Business Manager.
 const flightTitles=employeePositions.groups[0].positions.slice(0,employeePositions.groups[0].positions.indexOf('Supervisor')+1);
 const flightMarker=(user,scope)=>{const row=profiles.linked(user);if(row?.accountDisabled||row?.accountStatusPending)return false;if(require('./workspaceScope').isWorkspaceAdmin(user,row))return true;if(!row)return false;
  const access=require('./personalAccess'),covers=titles=>titles.includes(employeePositions.normalize(row.position))&&ownAccounts(row).some(allowed=>same(allowed,scope));
  if(isOps(row)&&covers(['Business Manager'])&&!opsPbb.denied(row,scope,'pbb.modifyFlights')&&access.permitted(row,'pbb.modifyFlights',true,row))return true;
  return access.permitted(row,'pbb.modifyFlights',covers(isOps(row)?['Business Manager']:flightTitles),scope);};
 app.post('/has-pbb-api/dashboard/flight-off',route((req,res)=>{
  profiles.status(req.hasUser);
  const scope=employeeAccounts.scope({station:String(req.body?.station||''),account:String(req.body?.account||'')});
  if(!flightMarker(req.hasUser,scope))fail('You need the Modify Flights permission for this account to change flights.',403);
  const {date,type}=req.body,flightNo=String(req.body.flightNo||'').trim().toUpperCase(),reason=req.body.reason??null;
  if(typeof date!=='string'||!validDate(date)||!['arrival','departure'].includes(type)||![null,'none','cancelled','direct'].includes(reason))fail('Select a flight, a date and a reason.');
  const leg=type==='arrival'?'inbound':'outbound',weekday=new Date(date+'T12:00:00Z').getUTCDay()||7;
  const pairs=schedule().pairs,extra=flightExtra.list(pairs,date,date).some(f=>same(f,scope)&&f.type===type&&f.flightNo===flightNo);
  if(!extra&&!pairs.some(pair=>same(pair,scope)&&pair[leg]?.flightNo===flightNo&&pair[leg].days.includes(weekday)))fail('This flight is not scheduled on this date.',404);
  res.json(flightOff.set({...scope,date,type,flightNo,reason,by:profiles.linked(req.hasUser)?.name||req.hasUser.email||'',at:stamp()}));
 }));
 const accountFlightList=pairs=>{const clock=require('./flightScheduleTime');return pairs.flatMap(pair=>['inbound','outbound'].filter(name=>pair[name]?.flightNo).map(name=>({station:pair.station,account:pair.airline||pair.account,type:name==='inbound'?'arrival':'departure',flightNo:pair[name].flightNo,aircraftType:pair[name].aircraftType||'',time:clock.scheduledTime(pair[name],new Intl.DateTimeFormat('en-CA',{timeZone:clock.zones[pair.station]||'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(store.now()),pair.station),days:pair[name].days})));};
 // Every aircraft type to choose from: the standard list plus the single types already used in Flight Config.
 const aircraftChoices=pairs=>[...new Set([...require('./flightAircraftTypes').flatMap(group=>group.types),...pairs.flatMap(pair=>[pair.inbound?.aircraftType,pair.outbound?.aircraftType]).filter(name=>name&&!name.includes(' / '))])].sort();
 // One month of an account's flights with the cancelled, added and changed ones, for the calendar in Jet Bridge Config.
 app.get('/has-pbb-api/dashboard/flight-days',route((req,res)=>{
  const month=String(req.query.month||today().slice(0,7));if(!validDate(month+'-01'))fail('Select a valid month.');
  // Modify Flights opens this without the rest of Config; everyone else needs the flight configuration permission.
  const asked=req.query.station&&req.query.account?employeeAccounts.scope({station:String(req.query.station),account:String(req.query.account)}):null,marker=!!asked&&flightMarker(req.hasUser,asked);
  if(!marker&&!dashboard(req.hasUser)&&!configEditor(req.hasUser))fail('Dashboard access denied.',403);
  const scope=marker?asked:(requestedConfigScopes(req.hasUser,req.query)||[])[0];if(!scope)fail('Select a station and account.');
  const pairs=schedule().pairs,start=month+'-01',end=month+'-31';
  res.json({...scope,month,today:today(),accountFlights:accountFlightList(pairs.filter(pair=>same(pair,scope))),offFlights:flightOff.list(scope,start,end),extraFlights:flightExtra.list(pairs,start,end).filter(f=>same(f,scope)),dayAircraft:flightAircraft.list(scope,start,end),aircraftTypes:aircraftChoices(pairs),canMarkFlights:flightMarker(req.hasUser,scope)});
 }));
 // Adds a flight for one date (e.g. cancelled today, leaves tomorrow), or removes one added before.
 app.post('/has-pbb-api/dashboard/flight-extra',route((req,res)=>{
  profiles.status(req.hasUser);
  const scope=employeeAccounts.scope({station:String(req.body?.station||''),account:String(req.body?.account||'')});
  if(!flightMarker(req.hasUser,scope))fail('You need the Modify Flights permission for this account to change flights.',403);
  const {date,type}=req.body,flightNo=String(req.body.flightNo||'').replace(/\s+/g,'').toUpperCase(),removed=req.body.remove===true,pairs=schedule().pairs;
  if(typeof date!=='string'||!validDate(date)||!['arrival','departure'].includes(type))fail('Select a date and a direction.');
  if(![...(employees.get().accounts||[]),...pairs].some(known=>same(employeeAccounts.scope(known),scope)))fail('Station / account not found.',404);
  const saved=flightExtra.list(pairs,date,date).find(f=>same(f,scope)&&f.type===type&&f.flightNo===flightNo);
  if(removed&&!saved)fail('This flight was not added on this date.',404);
  let time=saved?.time,aircraftType=null;
  if(!removed){
   if(!/^[A-Z0-9]{2,3}\d{1,4}$/.test(flightNo))fail('Enter a flight number such as QF93, without a letter at the end.');
   time=require('./flightScheduleTime').normalize(req.body.time);if(!time)fail('Enter the flight time.');
   if(saved||flightExtra.regular(pairs,{...scope,date,type,flightNo}))fail(flightNo+' is already in the list for this day.',409);
   aircraftType=aircraftName(req.body.aircraftType)||null;
  }
  const by=profiles.linked(req.hasUser)?.name||req.hasUser.email||'',change={...scope,date,type,flightNo,by,at:stamp()};
  db.transaction(()=>{flightExtra.set({...change,time,removed:removed?1:0});flightOff.set({...change,reason:null});flightAircraft.set({...change,aircraftType});})();
  res.json({...change,time,removed,aircraftType});
 }));
 // Changes the aircraft type of one flight on one date. An empty value or the usual type goes back to Flight Config.
 app.post('/has-pbb-api/dashboard/flight-aircraft',route((req,res)=>{
  profiles.status(req.hasUser);
  const scope=employeeAccounts.scope({station:String(req.body?.station||''),account:String(req.body?.account||'')});
  if(!flightMarker(req.hasUser,scope))fail('You need the Modify Flights permission for this account to change flights.',403);
  const {date,type}=req.body,flightNo=String(req.body.flightNo||'').trim().toUpperCase(),leg=type==='arrival'?'inbound':'outbound',pairs=schedule().pairs;
  if(typeof date!=='string'||!validDate(date)||!['arrival','departure'].includes(type))fail('Select a flight and a date.');
  const name=aircraftName(req.body.aircraftType),f={...scope,date,type,flightNo},regular=flightExtra.regular(pairs,f);
  if(!regular&&!flightExtra.list(pairs,date,date).some(x=>same(x,scope)&&x.type===type&&x.flightNo===flightNo))fail('This flight is not scheduled on this date.',404);
  const usual=pairs.find(pair=>same(pair,scope)&&pair[leg]?.flightNo===flightNo)?.[leg].aircraftType||'';
  res.json(flightAircraft.set({...f,aircraftType:!name||regular&&name===usual?null:name,by:profiles.linked(req.hasUser)?.name||req.hasUser.email||'',at:stamp()}));
 }));
 // Which PBB parts LAX/OPS does, per airline account, direction, role and flight.
 const opsDutyView=()=>{const pairs=schedule().pairs.filter(pair=>pair.station===opsDuty.OPS.station),{revision,rules}=opsDuty.current();return {revision,rules,flights:accountFlightList(pairs),accounts:[...new Set([...pairs.map(pair=>pair.account),...rules.map(rule=>rule.account)])].sort()};};
 app.get('/has-pbb-api/dashboard/ops-duty',route((req,res)=>res.json(opsDutyView())));
 app.post('/has-pbb-api/dashboard/ops-duty',route((req,res)=>{
  db.transaction(()=>{
   const first=!opsDuty.any();
   opsDuty.save(req.body||{},{known:new Set(opsDutyView().accounts),by:req.hasUser.email||'',at:stamp()});
   // The first duties also bring the OPS box back when it was hidden in "Accounts shown".
   const policy=qaAccountPolicy();if(first&&opsDuty.any()&&policy.hidden.some(opsDuty.isOps))saveQaAccounts({revision:policy.revision,hidden:policy.hidden.filter(scope=>!opsDuty.isOps(scope))});
  })();
  res.json(opsDutyView());
 }));
 app.get('/has-pbb-api/dashboard',route((req,res)=>{
  // Managers of LAX/OPS see the parts LAX/OPS is responsible for. Until any are set, every checklist an OPS employee took part in.
  const opsManager=!req.pbbQa&&opsDashboard(req),opsOnly=opsManager&&opsDuty.any(),opsTeam=opsManager&&!opsOnly;
  const safety=stationSafety(profiles.linked(req.hasUser));
  const allowed=opsOnly?opsDuty.OPS:opsTeam||req.pbbQa||safety||stationManager(profiles.linked(req.hasUser))?null:employeeAccounts.scope(employee(req.hasUser,selectedHeader(req),ownAccounts));
  // Accounts shown (QA): hidden accounts are left out for every QA viewer, restricted HQ QA viewers included.
  const qaPolicy=req.pbbQa?qaAccountPolicy():null,hiddenQaAccounts=new Set((qaPolicy?.hidden||[]).map(employeeAccounts.key));
  const personalScopes=opsOnly||safety||req.pbbQa&&restrictedQa(profiles.linked(req.hasUser))?null:require('./personalAccess').scopes(profiles.linked(req.hasUser),req.pbbQa?'qa.access':'pbb.dashboard');
  const visible=scope=>!scope.account?false:opsTeam?scope.station==='LAX':(!(req.pbbQa||safety)||qaStationAllows(req.hasUser,scope))&&(!personalScopes||personalScopes.some(allowed=>same(allowed,scope)))&&!employeeAccounts.isHeadquarter(scope)&&(!allowed||same(allowed,scope))&&(!req.pbbQa||!hiddenQaAccounts.has(employeeAccounts.key(scope)));
  const end=String(req.query.end||today());if(!validDate(end))fail('Select a valid end date.');
  const start=String(req.query.start||new Date(Date.parse(end)-6*86400000).toISOString().slice(0,10));
  if(!validDate(start)||!validDate(end)||start>end||(Date.parse(end)-Date.parse(start))/86400000>92)fail('Select a date range of up to 93 days.');
  const station=String(req.query.station||(safety?employeeAccounts.normalize(profiles.linked(req.hasUser).station):'ALL')).toUpperCase(),account=String(req.query.account||'ALL').toUpperCase();
  if((req.pbbQa||safety)&&station!=='ALL'&&!qaStationAllows(req.hasUser,{station}))fail('QA access is limited to your station.',403);
  if(allowed&&((station!=='ALL'&&station!==allowed.station)||(account!=='ALL'&&account!==allowed.account)))fail('You can only view your Main Account dashboard.',403);
  if(opsTeam&&station!=='ALL'&&station!=='LAX')fail('OPS dashboard access is limited to LAX.',403);
  const rowStation=opsTeam?'LAX':allowed?.station||station,rowAccount=allowed?.account||account;
  // One station: each account counts only the roles it does itself and LAX/OPS counts its own. All stations: whole flights, as nobody is listed apart.
  const splitRoles=opsDuty.any()&&rowStation===opsDuty.OPS.station,queryAccount=splitRoles&&rowAccount===opsDuty.OPS.account?'ALL':rowAccount;
  const fetched=db.prepare("SELECT data FROM has_pbb_records WHERE (?='ALL' OR station=?) AND (?='ALL' OR account=?) AND date>=? AND date<=? ORDER BY date,station,account,flight,bridge").all(rowStation,rowStation,queryAccount,queryAccount,start,end).map(x=>JSON.parse(x.data));
  const rows=(splitRoles?fetched.flatMap(opsDuty.split).filter(r=>rowAccount==='ALL'||r.account===rowAccount):fetched).filter(visible).filter(r=>!opsTeam||opsRecord(r));
  const teamScopes=opsTeam?db.prepare("SELECT data FROM has_pbb_records WHERE station='LAX' AND date>=? AND date<=?").all(start,end).map(x=>JSON.parse(x.data)).filter(opsRecord):[];
  const sidesOf=pairs=>splitRoles?opsDuty.pairs(pairs):pairs;
  const configured=sidesOf(schedule().pairs).filter(visible).filter(pair=>!opsTeam||teamScopes.some(r=>same(pair,r)));
  const roster=employees.get();
  const scopes=[...configured,...(splitRoles?[opsDuty.OPS]:[]),...(req.pbbQa||safety?roster.accounts||[]:[]),...roster.employees,...db.prepare('SELECT DISTINCT station,account FROM has_pbb_records').all()].map(e=>({station:e.station,account:e.account})).filter(visible).filter(scope=>!opsTeam||teamScopes.some(r=>same(scope,r))).filter((e,i,a)=>a.findIndex(x=>same(x,e))===i);
  const selectedScopes=scopes.filter(s=>(station==='ALL'||s.station===station)&&(account==='ALL'||s.account===account));
  const flightIdentity=r=>[r.station,r.account,r.date,r.movement||r.type||'arrival',r.flightNo].join('/');
  // Flights added for one date count like scheduled ones on that date only.
  const addedPairs=flightExtra.list(schedule().pairs,start,end).map(flightExtra.pair),extraPairs=sidesOf(addedPairs).filter(visible).filter(f=>!opsTeam||teamScopes.some(r=>same(f,r)));
  const offKeys=flightOff.keys(start,end);
  // Counts over one set of checklists (rows) and flights (configured and extraPairs).
  const tally=(rows,configured,extraPairs)=>{
  const counted=[...configured,...extraPairs];
  // A record is timed against the flight added for its own date first, then against the weekly schedule.
  const timePairs=r=>[...extraPairs.filter(pair=>(pair.inbound.dates||pair.outbound.dates)[0]===r.date),...configured];
  // A flight counts on a date when its weekday is scheduled and it was not taken out for that date.
  const flies=(pair,leg,date)=>(pair[leg].dates?pair[leg].dates.includes(date):pair[leg].days.includes(new Date(date+'T12:00:00Z').getUTCDay()||7))&&!offKeys.has(flightOff.key({station:pair.station,account:pair.airline||pair.account,date,type:leg==='inbound'?'arrival':'departure',flightNo:pair[leg].flightNo}));
  // Tow Off and Tow In are not flights: their checklists are listed, but no flight count includes them.
  const notTow=r=>!/^tow-/.test(r.movement||'');
  const isScheduled=r=>{const move=r.movement||r.type||'arrival',leg=move==='departure'?'outbound':'inbound';return notTow(r)&&counted.some(pair=>same(pair,r)&&pair[leg].flightNo===r.flightNo&&flies(pair,leg,r.date));};
  const partDone=r=>!r.completedAt&&(!!r.signatures?.driver||!!r.signatures?.spotter&&r.signatures.spotter.source!=='configured-ops-arrival');
  // Partly done scheduled flights not yet covered, split by which part was submitted. A flight with only Driver parts is driver-only; any Spotter part makes it spotter.
  const partial=(all,covered)=>{const roles=new Map();for(const r of all){if(!partDone(r)||!isScheduled(r))continue;const id=flightIdentity(r);if(covered.has(id))continue;const set=roles.get(id)||new Set();if(r.signatures?.driver)set.add('driver');if(r.signatures?.spotter&&r.signatures.spotter.source!=='configured-ops-arrival')set.add('spotter');roles.set(id,set);}let driverOnly=0;for(const set of roles.values())if(set.has('driver')&&!set.has('spotter'))driverOnly++;return {partialFlights:roles.size,spotterPartialFlights:roles.size-driverOnly,driverPartialFlights:driverOnly};};
  // spotter/driver<Leg>: scheduled flights in the leg whose Spotter / Driver part is signed (completed flights always included, also when only one role counts here).
  // Checklists on the arrival side are arrival + tow-off; on the departure side departure + tow-in.
  const legOf=r=>{const move=r.movement||r.type||'arrival';return move==='tow-in'||move==='departure'?'Departures':'Arrivals';};
  // Untimely: an arrival / departure checklist (not Tow) completed, or Spotter-signed, more than 180 minutes (3 h) after STA / STD, or more than 3 h before it.
  const lateMemo=new WeakMap(),spotterSigned=r=>!!r.signatures?.spotter&&r.signatures.spotter.source!=='configured-ops-arrival';
  const isLate=r=>{if(lateMemo.has(r))return lateMemo.get(r);let late=false;const move=r.movement||r.type||'arrival';if(move==='arrival'||move==='departure'){// Untimely when the checklist, or either operator's own signature, falls outside the window.
   for(const at of [r.completedAt,r.signatures?.driver?.at,spotterSigned(r)?spotterSubmittedAt({signatures:r.signatures}):null]){const t=at&&require('./pbbSubmitDelay').submitDelay(r,at,timePairs(r));if(t&&(t.delayMinutes>180||t.delayMinutes< -180)){late=true;break;}}}lateMemo.set(r,late);return late;};
  const legCounts=all=>{const out={};for(const leg of ['Arrivals','Departures']){const done=all.filter(r=>r.completedAt&&legOf(r)===leg);out['submitted'+leg]=new Set(done.filter(notTow).map(flightIdentity)).size;const coveredSet=new Set(done.filter(isScheduled).map(flightIdentity));out['covered'+leg]=coveredSet.size;out['checklists'+leg]=done.length;for(const role of ['spotter','driver'])out[role+leg]=new Set([...coveredSet,...all.filter(r=>legOf(r)===leg&&isScheduled(r)&&r.signatures?.[role]).map(flightIdentity)]).size;
   out['untimelyCovered'+leg]=new Set(done.filter(r=>isScheduled(r)&&isLate(r)).map(flightIdentity)).size;
   out['untimelySpotter'+leg]=new Set(all.filter(r=>legOf(r)===leg&&!r.completedAt&&isScheduled(r)&&spotterSigned(r)&&!coveredSet.has(flightIdentity(r))&&isLate(r)).map(flightIdentity)).size;
   const timed=all.filter(r=>legOf(r)===leg&&['arrival','departure'].includes(r.movement||r.type||'arrival')&&(r.completedAt||spotterSigned(r)));out['timedChecklists'+leg]=timed.length;out['untimelyChecklists'+leg]=timed.filter(isLate).length;}
  out.untimelyCovered=out.untimelyCoveredArrivals+out.untimelyCoveredDepartures;out.untimelySpotter=out.untimelySpotterArrivals+out.untimelySpotterDepartures;return out;};
  const counts=all=>{const done=all.filter(r=>r.completedAt),covered=new Set(done.filter(isScheduled).map(flightIdentity));return {submittedFlights:new Set(done.filter(notTow).map(flightIdentity)).size,coveredFlights:covered.size,...partial(all,covered),submittedChecklists:done.length,pending:all.filter(r=>!r.completedAt).length,...legCounts(all)};};
  const expected=(date,scope)=>{return counted.filter(pair=>same(pair,scope)).reduce((n,pair)=>n+Number(flies(pair,'inbound',date))+Number(flies(pair,'outbound',date)),0);};
  const expectedLeg=(date,scope,leg)=>{return counted.filter(pair=>same(pair,scope)).reduce((n,pair)=>n+Number(flies(pair,leg,date)),0);};
  return {counted,timePairs,flies,legOf,legCounts,counts,expected,expectedLeg};
  };
  const own=tally(rows,configured,extraPairs),{counted,timePairs,flies,legOf}=own;
  // Station totals count every flight once, with both signatures, although its two roles can sit under two accounts.
  const whole=splitRoles&&rowAccount==='ALL'?{rows:fetched.filter(visible),...tally(fetched.filter(visible),schedule().pairs.filter(visible),addedPairs.filter(visible))}:{rows,...own};
  const daily=[];for(let d=Date.parse(start);d<=Date.parse(end);d+=86400000){const date=new Date(d).toISOString().slice(0,10);daily.push({date,expectedFlights:selectedScopes.reduce((n,s)=>n+whole.expected(date,s),0),expectedArrivals:selectedScopes.reduce((n,s)=>n+whole.expectedLeg(date,s,'inbound'),0),expectedDepartures:selectedScopes.reduce((n,s)=>n+whole.expectedLeg(date,s,'outbound'),0),...whole.counts(whole.rows.filter(r=>r.date===date))});}
  // QA: employees in the selected scope with a PBB license whose expiry is today or later (Pacific time), as on Admin statistics.
  let drivers;
  {
   const ptToday=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const staff=roster.employees.filter(row=>!employeeAccounts.isHeadquarter(row)&&selectedScopes.some(s=>employeeAccounts.belongs(row,s)));
   const valid=staff.map(row=>({row,licenses:terminalLicense.all(row).filter(l=>terminalLicense.valid(l,ptToday)).map(({terminal,expiry})=>({terminal,expiry})).sort((a,b)=>a.expiry.localeCompare(b.expiry))})).filter(x=>x.licenses.length);
   // Who signs most often as Spotter / Driver in this range (any signed part counts; automatic OPS arrival Spotter excluded).
   const leaders=role=>{const people=new Map();for(const r of rows){const s=r.signatures?.[role];if(!s?.name||role==='spotter'&&s.source==='configured-ops-arrival')continue;const key=String(s.employeeId||s.uid||s.name.trim().toLowerCase());const entry=people.get(key)||{name:s.name,count:0,arrivals:0,departures:0,accounts:new Set()};entry.count++;entry[legOf(r)==='Arrivals'?'arrivals':'departures']++;entry.accounts.add(r.account);people.set(key,entry);}return {people:people.size,checklists:[...people.values()].reduce((n,e)=>n+e.count,0),top:[...people.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name)).slice(0,10).map(e=>({...e,accounts:[...e.accounts].sort()}))};};
   drivers={leaders:{spotter:leaders('spotter'),driver:leaders('driver')},today:ptToday,total:staff.length,valid:valid.length,...(station!=='ALL'&&account!=='ALL'?{list:valid.map(({row,licenses})=>({id:row.id,name:row.name||'',position:row.position||'',station:employeeAccounts.scope(row).station,account:employeeAccounts.scope(row).account,licenses})).sort((a,b)=>a.licenses.at(-1).expiry.localeCompare(b.licenses.at(-1).expiry)||a.name.localeCompare(b.name))}:{})};
  }
  // days: per date [expected, covered, Spotter only, Driver only] for Arrivals then Departures (Account × Date matrices, station bars).
  const rowsFor=({rows,legCounts,counts,expected,expectedLeg})=>{
  const legDays=s=>{const scopeRows=rows.filter(r=>same(r,s));return daily.map(d=>{const c=legCounts(scopeRows.filter(r=>r.date===d.date));return ['Arrivals','Departures'].flatMap(leg=>{const e=expectedLeg(d.date,s,leg==='Arrivals'?'inbound':'outbound'),done=Math.min(e,c['covered'+leg]);return [e,done,Math.max(0,Math.min(e,c['spotter'+leg])-done),Math.max(0,Math.min(e,c['driver'+leg])-done)];});});};
  return selectedScopes.map(s=>({...s,weeklyArrivals:configured.filter(pair=>same(pair,s)).reduce((n,pair)=>n+pair.inbound.days.length,0),weeklyDepartures:configured.filter(pair=>same(pair,s)).reduce((n,pair)=>n+pair.outbound.days.length,0),expectedFlights:daily.reduce((n,d)=>n+expected(d.date,s),0),...counts(rows.filter(r=>same(r,s))),days:legDays(s)}));
  };
  const byScope=rowsFor({rows,...own});
  // The same rows with whole flights, for station totals that must not count a shared flight twice.
  const flightScopes=whole.rows===rows?undefined:rowsFor(whole);
  const missing=[];
  if((req.pbbQa||safety)&&station!=='ALL'&&account!=='ALL'){
   const covered=new Set(rows.filter(r=>r.completedAt).map(flightIdentity));
   const pairs=counted.filter(pair=>pair.station===station&&pair.account===account);
   for(const {date} of daily){
    for(const pair of pairs){
     for(const [type,name] of [['arrival','inbound'],['departure','outbound']]){
      const leg=pair[name];
      const flight={station,account,date,type,movement:type,flightNo:leg.flightNo};
      if(flies(pair,name,date)&&!covered.has(flightIdentity(flight)))missing.push({date,type,flightNo:leg.flightNo});
     }
    }
   }
  }
  // Account view: that account's configured flights, shown above the KPI cards (same rows as Flight Schedule).
  const accountFlights=(allowed?.account||account)==='ALL'||opsTeam?undefined:accountFlightList(configured.filter(pair=>selectedScopes.some(s=>same(pair,s))));
  // Edit button on the account flight tables: same rule as saving through /dashboard/config for that station/account.
  const opsView=selectedScopes.length===1&&opsDuty.isOps(selectedScopes[0]);
  // Flights of this account that LAX/OPS does completely, so its manager can see where they went.
  const opsFlights=accountFlights&&splitRoles&&!opsView?accountFlightList(schedule().pairs.filter(pair=>selectedScopes.some(s=>same(pair,s)))).filter(f=>opsDuty.roles(f).length===2).map(({type,flightNo})=>({type,flightNo})):undefined;
  const canEditFlights=!!accountFlights&&!opsView&&(()=>{try{const scope=selectedScopes[0];return selectedScopes.length===1&&(dashboard(req.hasUser)||configEditor(req.hasUser)&&(configScopes(req.hasUser)||[]).some(s=>same(s,scope)));}catch{return false;}})();
  // Flights taken out of the statistics, for the whole calendar months shown (upcoming days can be marked ahead).
  const monthStart=start.slice(0,7)+'-01',monthEnd=end.slice(0,7)+'-31';
  // Changes for one date are made in the airline account; LAX/OPS sees those of its own flights.
  const opsChanges=list=>list.filter(f=>opsDuty.roles(f).length).map(f=>({...f,...opsDuty.OPS,airline:f.account}));
  const offFlights=accountFlights&&selectedScopes.length===1?opsView?opsChanges(flightOff.all(monthStart,monthEnd)):flightOff.list(selectedScopes[0],monthStart,monthEnd):undefined;
  const extraFlights=offFlights&&(list=>opsView?opsChanges(list):list.filter(f=>same(f,selectedScopes[0])&&!(splitRoles&&opsDuty.roles(f).length===2)))(flightExtra.list(schedule().pairs,monthStart,monthEnd));
  const dayAircraft=offFlights&&(opsView?opsChanges([...new Set(opsDuty.current().rules.map(rule=>rule.account))].flatMap(account=>flightAircraft.list({station:opsDuty.OPS.station,account},monthStart,monthEnd))):flightAircraft.list(selectedScopes[0],monthStart,monthEnd)),aircraftTypes=offFlights&&aircraftChoices(schedule().pairs);
  const canMarkFlights=!!offFlights&&!opsView&&flightMarker(req.hasUser,selectedScopes[0]);
  // LAX/OPS managers also keep the checklists their employees did outside these duties; those are listed but never counted.
  const outside=opsOnly?fetched.filter(r=>!opsDuty.roles(r).length&&opsRecord(r)).map(r=>({...r,account:opsDuty.OPS.account,airline:r.account,outsideDuty:true})):[];
  const listed=outside.length?[...rows,...outside].sort((a,b)=>a.date.localeCompare(b.date)):rows;
  const pdfPart=r=>r.completedAt?'full':spotterSubmittedAt(r)?'spotter':driverSubmittedAt(r)?'driver':null;
  res.json({opsTeam,opsFlights,flightScopes,canManageOpsDuty:opsDutyManager(req.hasUser),accountFlights,offFlights,extraFlights,dayAircraft,aircraftTypes,canMarkFlights,canEditFlights,station:opsTeam?'LAX':allowed?.station||station,account:allowed?.account||account,start,end,daily,scopes:allowed?[allowed]:scopes,byScope,drivers,...(req.pbbQa?{missing,canManageAccounts:qaAccountsManager(req.hasUser),accountVisibilityRevision:qaPolicy.revision}:{}),records:(req.pbbQa&&(station==='ALL'||account==='ALL')?[]:listed).map(view=>[view,opsDuty.raw(view)]).map(([{answers,signatures,evidence,...r},raw])=>({...r,pdfPart:pdfPart(raw),pendingOperators:pendingOperators({...r,signatures}),spotterSubmittedAt:spotterSubmittedAt({signatures}),driverSubmittedAt:driverSubmittedAt({signatures}),submitTiming:require('./pbbSubmitDelay').submitDelay(r,r.completedAt||spotterSubmittedAt({signatures}),timePairs(r)),pdfAvailable:pdfAvailable(raw,store.now()),signedAt:{driver:signatures.driver?.at||null,spotter:signatures.spotter?.at||null},signTiming:{driver:require('./pbbSubmitDelay').submitDelay(r,signatures.driver?.at,timePairs(r)),spotter:require('./pbbSubmitDelay').submitDelay(r,signatures.spotter?.at,timePairs(r))},operators:Object.fromEntries(Object.entries(signatures).map(([role,s])=>[role,s.name]))}))});
 }));
 // Roles taken by someone who has not signed yet, so the dashboard can name them (e.g. Spotter Ready, not signed).
 function pendingOperators(r){if(r.completedAt)return {};const people=(employees.getAll||employees.get).call(employees).employees||[];return Object.fromEntries(['driver','spotter'].filter(role=>!r.signatures?.[role]&&r.owners?.[role]).map(role=>[role,{name:people.find(p=>p.id===r.owners[role])?.name||'',ready:r.ready?.[role]===true}]).filter(([,v])=>v.name));}
 let backfillQueue=Promise.resolve(),closed=false;
 function backfillPdfTimes(scope,month){
  const run=async()=>{
   const result={checked:0,updated:0,missing:0,failed:0};
   for(const row of db.prepare('SELECT id,data FROM has_pbb_records').all()){
    if(closed)break;const r=JSON.parse(row.data);
    /* Admin-entered flights (lost checklists) have no PDF to read. */if(r.backfill||!r.completedAt||!pdfAvailable(r,store.now())||scope&&!same(scope,r)||month&&r.date.slice(0,7)!==month)continue;
    result.checked++;
    try{const before=r.pdfDaTime;await ensurePdf(r);const after=get(r.id).pdfDaTime;if(after){if(!before||before.time!==after.time||before.cell!==after.cell)result.updated++;}else result.missing++;}
    catch(error){result.failed++;console.error('PBB PDF time backfill:',r.id,error.message);}
   }
   return result;
  };
  const job=backfillQueue.then(run);backfillQueue=job.catch(()=>{});return job;
 }
 const timeJobs=new Map();
 const movementIsTow=r=>['tow-off','tow-in'].includes(r.movement);
 function syncTime(id){
  if(!syncFlightTime||movementIsTow(get(id)))return Promise.resolve();if(timeJobs.has(id))return timeJobs.get(id);
  const r=get(id);if(!r.signatures?.driver||!r.blockTime||['saved','superseded'].includes(r.daTimeSync?.status))return Promise.resolve();
  const current=()=>{try{const latest=get(id);return latest.resetToken===r.resetToken&&latest.signatures?.driver?.at===r.signatures.driver.at&&latest.blockTime===r.blockTime;}catch{return false;}};
  const job=(async()=>{try{const result=await syncFlightTime(r,current);if(current()){const latest=get(id);latest.daTimeSync={status:result.superseded?'superseded':'saved',cell:result.cell,at:stamp()};put(latest);publish(latest);}}catch(error){if(current()){const latest=get(id);latest.daTimeSync={status:'failed',error:error.message};put(latest);publish(latest);}}finally{timeJobs.delete(id);}})();timeJobs.set(id,job);return job;
 }
 const retryTimes=()=>{for(const row of db.prepare('SELECT id,data FROM has_pbb_records').all()){const r=JSON.parse(row.data);if(r.blockTime&&r.signatures?.driver&&r.daTimeSync&&!['saved','superseded'].includes(r.daTimeSync.status))void syncTime(row.id);}};
 const push=require('./approvalPush').getPushService(employees.db),signReminder=push?require('./pbbSignReminder').createSignReminder({db,employees,schedule,flightOff,flightExtra,opsDuty,push,now:()=>store.now()}):null;
 const timeTimer=setInterval(retryTimes,30000);timeTimer.unref();retryTimes();
 for(const row of db.prepare('SELECT id,data FROM has_pbb_records').all()){const r=JSON.parse(row.data);if(r.completedAt&&(r.delivery.status!=='ready'||r.station==='LAX'&&r.account==='MU'&&['pending','failed'].includes(r.discordDelivery?.status)))void deliver(row.id);}
 return {deliver,get,backfillPdfTimes,flushProblemMail:problemMail.tick,close(){closed=true;signReminder?.close();clearInterval(timeTimer);problemMail.close();clearInterval(cleanupTimer);for(const s of streams)s.res.end();for(const sub of flightStreams)sub.res.end();}};
}
module.exports={registerHasPbb};
