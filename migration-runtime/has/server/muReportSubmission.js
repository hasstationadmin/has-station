const {openFinanceStore}=require('./financeStore'),{periods}=require('./financePeriods'),{reportMonth}=require('./hasReportCalendar'),math=require('../public/has-report-math');
const {dailyActivityApplies}=require('./reportApplicability');
const {submissionAccounts,submissionAccount,attachmentTable,registerAttachments}=require('./muReportAttachments');
const KINDS=['wwh','da','rechargeable'];
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const present=value=>value!==null&&value!==undefined&&String(value).trim()!=='';
function wwhMissing(model,period){if(!model)return ['Save the WWH report'];const row=period.week+4,values=model.calculated||math.calculate(model.cells),value=a=>model.cells[a]?.formula?values[a]:model.cells[a]?.value,missing=[];for(const [column,label] of [['C','Contracted hours daily'],['F','Actual AE hours · REG']]){const v=value(column+row);if(!present(v))missing.push(label);else if(math.isError(v)||!Number.isFinite(Number(v))||Number(v)<0)missing.push('Invalid '+label);}for(const [address,v] of Object.entries(values))if(Number(address.match(/\d+$/)?.[0])===row&&math.isError(v))missing.push('Calculation '+address);return [...new Set(missing)];}
function daMissing(model,day,prepared){if(!model)return ['Save the DA report'];const block=model.days.find(d=>d.day===day);if(!block)return ['Date not in this month'];const values=prepared?.values||model.calculated||math.calculate(model.cells),value=a=>model.cells[a]?.formula?values[a]:model.cells[a]?.value,result=prepared?.result||require('../public/has-da-guide').assess(model,values),missing=[];for(const row of result.rows.filter(r=>r.day===day)){if(![...'CDEFGHIJK'].some(c=>present(value(c+row.row))))continue;for(const item of row.missing)missing.push((present(value('C'+row.row))?value('C'+row.row)+': ':'')+item.label);}const counts=[];for(let r=block.start;r<=block.end;r++)if(model.cells['L'+r])counts.push(value('L'+r));if(!counts.some(v=>present(v)&&Number.isSafeInteger(Number(v))&&Number(v)>=0))missing.push('# Flights (enter 0 for a no-flight day)');return [...new Set(missing)];}
function createPilot({source,scope={station:'LAX',account:'MU'},db=source.database(),now=()=>new Date(),delayMs=0,authorizeActor=()=>true}){
 const account=submissionAccount(scope);
 if(!account)fail('Submission dashboard is unavailable for this account.',403);
 const namespace=account.toLowerCase(),attachmentsTable=attachmentTable(account);
 db.exec(`CREATE TABLE IF NOT EXISTS ${namespace}_submission_marks(month TEXT NOT NULL,day INTEGER NOT NULL,checked INTEGER NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(month,day));
 CREATE TABLE IF NOT EXISTS ${namespace}_submission_jobs(month TEXT NOT NULL,kind TEXT NOT NULL,period INTEGER NOT NULL,status TEXT NOT NULL,due_at TEXT,next_attempt TEXT,queued_by TEXT NOT NULL,submission_id TEXT,error TEXT NOT NULL DEFAULT '',generation INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL,PRIMARY KEY(month,kind,period));
 CREATE TABLE IF NOT EXISTS ${namespace}_submission_events(id INTEGER PRIMARY KEY AUTOINCREMENT,month TEXT NOT NULL,kind TEXT NOT NULL,unit INTEGER NOT NULL,action TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS ${namespace}_submission_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS ${namespace}_submission_confirmations(month TEXT PRIMARY KEY,source_revisions TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS ${namespace}_submission_events_month ON ${namespace}_submission_events(month,id);`);
 const legacyPolicy=!db.prepare(`SELECT 1 FROM ${namespace}_submission_settings WHERE key='countdown-10m'`).get();let migrateNeeded=legacyPolicy&&db.prepare(`SELECT 1 FROM ${namespace}_submission_jobs WHERE status IN ('scheduled','processing','error') LIMIT 1`).get(),migration;if(!migrateNeeded)db.prepare(`INSERT OR REPLACE INTO ${namespace}_submission_settings VALUES('countdown-10m','10')`).run();
 const archive=openFinanceStore(db),streams=new Set();let timer,running=false,closed=false;
 const event=(month,kind,unit,action,actor)=>db.prepare(`INSERT INTO ${namespace}_submission_events(month,kind,unit,action,actor,at) VALUES(?,?,?,?,?,?)`).run(month,kind,unit,action,actor,now().toISOString());
 const revision=month=>db.prepare(`SELECT COALESCE(MAX(id),0) AS revision FROM ${namespace}_submission_events WHERE month=?`).get(month).revision;
 const jobs=month=>db.prepare(`SELECT * FROM ${namespace}_submission_jobs WHERE month=? ORDER BY period,kind`).all(month);
 const job=(month,kind,period)=>db.prepare(`SELECT * FROM ${namespace}_submission_jobs WHERE month=? AND kind=? AND period=?`).get(month,kind,period);
 const marks=month=>Object.fromEntries(db.prepare(`SELECT day,checked FROM ${namespace}_submission_marks WHERE month=?`).all(month).map(r=>[r.day,Boolean(r.checked)]));
 const rangeCache=new Map(),snapshotCache=new Map();
 const bounded=(cache,key,load)=>{if(cache.has(key))return cache.get(key);const pending=Promise.resolve().then(load);cache.set(key,pending);while(cache.size>4)cache.delete(cache.keys().next().value);pending.catch(()=>{if(cache.get(key)===pending)cache.delete(key)});return pending};
 const ranges=month=>bounded(rangeCache,month,async()=>periods(await require('./hasReports').template('wwh',month,scope)));
 const reviewed=j=>Boolean(j?.status==='submitted'&&db.prepare('SELECT status FROM finance_review_events WHERE submission_id=? ORDER BY id DESC LIMIT 1').get(j.submission_id)?.status==='reviewed');
 function revisionRequest(job){
  if(!job||['processing','scheduled'].includes(job.status))return null;
  const hasRequests=Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE name='finance_revision_requests'").get());
  let revision;
  if(job.status==='submitted')revision=db.prepare("SELECT id,notes,reviewer,at,status FROM finance_review_events WHERE submission_id=? ORDER BY id DESC LIMIT 1").get(job.submission_id);
  else if(hasRequests)revision=db.prepare("SELECT e.id,e.notes,e.reviewer,e.at,e.status FROM finance_revision_requests r JOIN finance_submissions s ON s.id=r.submission_id JOIN finance_review_events e ON e.submission_id=s.id WHERE r.resolved_by IS NULL AND s.station=? AND s.account=? AND s.month=? AND s.kind=? AND (s.kind='rechargeable' OR json_extract(s.snapshot,'$.reportingPeriod.week')=?) ORDER BY e.id DESC LIMIT 1").get(scope.station,scope.account,job.month,job.kind,job.period);
  if(revision?.status==='revision-requested'&&hasRequests&&db.prepare("SELECT 1 FROM sqlite_master WHERE name='finance_revision_targets'").get()){
   const request=db.prepare("SELECT t.targets FROM finance_revision_requests r LEFT JOIN finance_revision_targets t ON t.request_id=r.id JOIN finance_submissions s ON s.id=r.submission_id WHERE r.resolved_by IS NULL AND s.station=? AND s.account=? AND s.month=? AND s.kind=? AND (s.kind='rechargeable' OR json_extract(s.snapshot,'$.reportingPeriod.week')=?) ORDER BY r.at DESC,r.event_count DESC LIMIT 1").get(scope.station,scope.account,job.month,job.kind,job.period);
   revision.targets=JSON.parse(request?.targets||'[]');
  }
  return revision;
 }
 const needsRevision=j=>revisionRequest(j)?.status==='revision-requested';
 const locked=j=>j&&(reviewed(j)||j.status==='processing'||j.status==='scheduled'&&Date.parse(j.due_at)<=now().getTime());
 const dto=j=>j?{revisionRequested:Boolean(needsRevision(j)),revisionRequest:needsRevision(j)?revisionRequest(j):null,reviewed:reviewed(j),status:j.status,dueAt:j.due_at,submittedId:j.submission_id,error:j.error,queuedBy:j.queued_by,locked:Boolean(locked(j))}:{status:'idle',dueAt:null,submittedId:null,error:'',locked:false,reviewed:false};
 const snapshot=(month,kind,exportFile=false,cacheView=false)=>{const capture=()=>source.capture(scope,kind,month,{exportFile,allowEmpty:true});if(exportFile||!cacheView)return capture();const key=JSON.stringify([month,kind,source.revisions(scope,month)]);return bounded(snapshotCache,key,capture)};
 const sourceToken=month=>JSON.stringify(source.revisions(scope,month));
 function invalidateNow(month,list,actor){let changed=false;db.transaction(()=>{for(const pending of jobs(month).filter(j=>['scheduled','processing','error'].includes(j.status))){db.prepare(`UPDATE ${namespace}_submission_jobs SET status='cancelled',due_at=NULL,next_attempt=NULL,error='Report changed. Confirm again.',generation=generation+1,updated_at=? WHERE month=? AND kind=? AND period=?`).run(now().toISOString(),month,pending.kind,pending.period);event(month,pending.kind,pending.period,'invalidated',actor);changed=true}for(const period of list){if(job(month,'da',period.week)?.status==='submitted')continue;const result=db.prepare(`UPDATE ${namespace}_submission_marks SET checked=0,updated_by=?,updated_at=? WHERE month=? AND day BETWEEN ? AND ? AND checked=1`).run(actor,now().toISOString(),month,period.from,period.to);if(result.changes){event(month,'da',period.week,'invalidated',actor);changed=true}}db.prepare(`INSERT OR REPLACE INTO ${namespace}_submission_confirmations VALUES(?,?)`).run(month,sourceToken(month));})();if(changed)publish(month);return changed}
 async function policyReady(){if(!migrateNeeded)return;if(!migration)migration=(async()=>{const months=db.prepare(`SELECT DISTINCT month FROM ${namespace}_submission_jobs WHERE status IN ('scheduled','processing','error')`).all();for(const item of months)invalidateNow(item.month,await ranges(item.month),'countdown-policy-change');db.prepare(`INSERT OR REPLACE INTO ${namespace}_submission_settings VALUES('countdown-10m','10')`).run();migrateNeeded=false})();try{await migration}finally{if(migrateNeeded)migration=null}}
 async function fresh(month){await policyReady();const saved=db.prepare(`SELECT source_revisions FROM ${namespace}_submission_confirmations WHERE month=?`).get(month);if(saved?.source_revisions===sourceToken(month))return false;return invalidateNow(month,await ranges(month),'report-edit')}
 async function invalidate(month,actor){reportMonth(month);await policyReady();invalidateNow(month,await ranges(month),actor);return {ok:true,revision:revision(month)}}
 async function state(month,allowed=Object.fromEntries(KINDS.map(k=>[k,true]))){
  reportMonth(month);const includesDA=dailyActivityApplies(scope);if(!includesDA)allowed={...allowed,da:false};await fresh(month);const list=await ranges(month),allMarks=marks(month),liveRevision=token(month);
  const weeks=list.map(p=>{const days=Array.from({length:p.to-p.from+1},(_,i)=>p.from+i),daily=days.map(day=>({day,checked:Boolean(allMarks[day]),missing:[]}));
   return {...p,wwh:{...dto(allowed.wwh?job(month,'wwh',p.week):null),allowed:Boolean(allowed.wwh),missing:[]},da:{...dto(allowed.da?job(month,'da',p.week):null),allowed:Boolean(allowed.da),days:allowed.da?daily:[],checkedCount:allowed.da?daily.filter(d=>d.checked).length:0,totalDays:days.length,missing:[]}};
  });
  return {enabled:true,includesDA,scope,month,serverNow:now().toISOString(),liveRevision,revision:revision(month),weeks,rechargeable:{...dto(allowed.rechargeable?job(month,'rechargeable',0):null),allowed:Boolean(allowed.rechargeable),missing:[]}};
 }

 function queue(month,kind,period,actor){const old=job(month,kind,period),dueAt=new Date(now().getTime()+delayMs).toISOString();db.prepare(`INSERT INTO ${namespace}_submission_jobs(month,kind,period,status,due_at,queued_by,submission_id,error,generation,updated_at) VALUES(?,?,?,'scheduled',?,?,NULL,'',1,?) ON CONFLICT(month,kind,period) DO UPDATE SET status='scheduled',due_at=excluded.due_at,next_attempt=NULL,queued_by=excluded.queued_by,submission_id=NULL,error='',generation=${namespace}_submission_jobs.generation+1,updated_at=excluded.updated_at`).run(month,kind,period,dueAt,actor,now().toISOString());event(month,kind,period,'scheduled',actor);return old;}
 function cancel(month,kind,period,actor){db.prepare(`UPDATE ${namespace}_submission_jobs SET status='cancelled',due_at=NULL,error='',generation=generation+1,updated_at=? WHERE month=? AND kind=? AND period=?`).run(now().toISOString(),month,kind,period);event(month,kind,period,'cancelled',actor);}
 async function mark(month,body,actor){reportMonth(month);await fresh(month);const {kind,checked}=body;if(kind==='da'&&!dailyActivityApplies(scope))fail('DA is not applicable to this account.',403);if(kind==='da'&&body.day!==undefined&&!Number.isInteger(Number(body.day)))fail('Choose a valid date.');if(!KINDS.includes(kind)||typeof checked!=='boolean')fail('Choose a report and checked state.');const list=await ranges(month);let period=kind==='rechargeable'?{week:0}:list.find(p=>p.week===Number(body.week));if(kind==='da'&&body.day!==undefined)period=list.find(p=>Number(body.day)>=p.from&&Number(body.day)<=p.to);if(!period)fail('Choose a valid week or date.');const unit=period.week,existing=job(month,kind,unit);if(locked(existing))fail(existing.status==='submitted'?'Finance has reviewed this report. Its submission is locked.':'This submission is being sent.',409);
  db.transaction(()=>{if(body.revision!==revision(month))fail('Submission checks changed in another session. Reloading the latest state.',409);const current=job(month,kind,unit);if(locked(current))fail('Finance has reviewed this report or it is still being sent.',409);if(current?.status==='submitted'){if(needsRevision(current)){if(!checked)fail('Update the report, then click its revision icon to resubmit.',409);}else{if(checked)return;archive.withdraw(current.submission_id,actor);if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='finance_revision_requests'").get())db.prepare('UPDATE finance_revision_requests SET resolved_by=NULL WHERE resolved_by=?').run(current.submission_id);}}
   if(kind==='da'){{const days=body.day===undefined?Array.from({length:period.to-period.from+1},(_,i)=>period.from+i):[Number(body.day)];for(const day of days){if(marks(month)[day]===checked)continue;db.prepare(`INSERT OR REPLACE INTO ${namespace}_submission_marks VALUES(?,?,?,?,?)`).run(month,day,Number(checked),actor,now().toISOString());event(month,'da',day,checked?'checked':'unchecked',actor);}}
    const saved=marks(month),complete=Array.from({length:period.to-period.from+1},(_,i)=>period.from+i).every(day=>saved[day]);if(complete&&current?.status!=='scheduled')queue(month,kind,unit,actor);if(!complete&&['scheduled','error','submitted'].includes(current?.status))cancel(month,kind,unit,actor);
   }else if(checked){if(current?.status!=='scheduled')queue(month,kind,unit,actor);}else if(['scheduled','error','submitted'].includes(current?.status))cancel(month,kind,unit,actor);
  })();publish(month);if(delayMs===0)await tick();return {ok:true,revision:revision(month)};
 }
 async function tick(){if(running||closed)return;running=true;try{const months=new Set([...db.prepare(`SELECT month FROM ${namespace}_submission_confirmations`).all().map(r=>r.month),...db.prepare(`SELECT DISTINCT month FROM ${namespace}_submission_jobs WHERE status IN ('scheduled','processing','error')`).all().map(r=>r.month)]);for(const month of months)await fresh(month);const due=db.prepare(`SELECT * FROM ${namespace}_submission_jobs WHERE status='scheduled' AND due_at<=? AND (next_attempt IS NULL OR next_attempt<=?) ORDER BY due_at`).all(now().toISOString(),now().toISOString());for(const pending of due){if(closed)break;const claimed=db.prepare(`UPDATE ${namespace}_submission_jobs SET status='processing',updated_at=? WHERE month=? AND kind=? AND period=? AND status='scheduled' AND generation=?`).run(now().toISOString(),pending.month,pending.kind,pending.period,pending.generation);if(!claimed.changes)continue;publish(pending.month);try{if(!authorizeActor(pending.queued_by,pending.kind))fail('The submitter no longer has permission for this report and account.',403);const list=await ranges(pending.month),period=pending.kind==='rechargeable'?list.at(-1):list.find(p=>p.week===pending.period);if(!period)fail('The reporting week is unavailable.');const capture=await snapshot(pending.month,pending.kind,true);if(!capture)fail('The saved report is unavailable.');if(closed)break;
     db.transaction(()=>{if(!authorizeActor(pending.queued_by,pending.kind))fail('The submitter no longer has permission for this report and account.',403);const current=job(pending.month,pending.kind,pending.period);if(current?.status!=='processing'||current.generation!==pending.generation)fail('The submission state changed.',409);if(JSON.stringify(source.revisions(scope,pending.month))!==JSON.stringify(capture.sourceRevisions))fail('The report changed during preparation. Retrying.',409);capture.snapshot.reportingPeriod={month:pending.month,week:period.week,from:period.from,to:period.to,label:period.label};const submitted=archive.add(scope,pending.month,pending.kind,capture,pending.queued_by);if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='finance_revision_requests'").get())db.prepare("UPDATE finance_revision_requests SET resolved_by=? WHERE resolved_by IS NULL AND submission_id IN (SELECT id FROM finance_submissions WHERE station=? AND account=? AND month=? AND kind=? AND COALESCE(json_extract(snapshot,'$.reportingPeriod.week'),0)=?)").run(submitted.id,scope.station,scope.account,pending.month,pending.kind,period.week);db.prepare(`UPDATE ${namespace}_submission_jobs SET status='submitted',submission_id=?,error='',updated_at=? WHERE month=? AND kind=? AND period=?`).run(submitted.id,now().toISOString(),pending.month,pending.kind,pending.period);event(pending.month,pending.kind,pending.period,'submitted',pending.queued_by);})();
    }catch(error){if(closed)break;await fresh(pending.month);const latest=job(pending.month,pending.kind,pending.period);if(latest?.status!=='processing'||latest.generation!==pending.generation)continue;const retry=error.status===409||error.status>=500||!error.status;db.prepare(`UPDATE ${namespace}_submission_jobs SET status=?,next_attempt=?,error=?,updated_at=? WHERE month=? AND kind=? AND period=? AND status=\'processing\'`).run(retry?'scheduled':'error',retry?new Date(now().getTime()+5000).toISOString():null,String(error.message).slice(0,2000),now().toISOString(),pending.month,pending.kind,pending.period);event(pending.month,pending.kind,pending.period,'error',pending.queued_by);}publish(pending.month);}
  }finally{running=false;}}
 function token(month){const reports=db.prepare("SELECT kind,json_extract(data,'$.revision') AS revision FROM has_reports WHERE scope=? AND month=? AND kind IN ('wwh','da','rechargeable') ORDER BY kind").all(JSON.stringify([scope.station,scope.account]),month);const attachments=db.prepare(`SELECT 1 FROM sqlite_master WHERE name='${attachmentsTable}'`).get()?db.prepare(`SELECT slot,id FROM ${attachmentsTable} WHERE month=? AND expires_at>? ORDER BY slot`).all(month,now().toISOString()):[];const review=db.prepare('SELECT COALESCE(MAX(e.id),0) AS revision FROM finance_review_events e JOIN finance_submissions s ON s.id=e.submission_id WHERE s.station=? AND s.account=? AND s.month=?').get(scope.station,scope.account,month).revision;return JSON.stringify([revision(month),reports,attachments,review]);}
 function publish(month){for(const sub of streams)if(sub.month===month)sub.send();}
 function stream(req,res,month,validate){reportMonth(month);const sub={month,send(){try{validate();const next=token(month),changed=next!==sub.lastToken;sub.lastToken=next;res.write(changed?'event: revision\ndata: '+JSON.stringify({revision:next})+'\n\n':': keep-alive\n\n')}catch{res.end()}}};res.set({'Content-Type':'text/event-stream','Cache-Control':'private, no-store, no-transform','X-Accel-Buffering':'no','Connection':'keep-alive'});res.flushHeaders();streams.add(sub);sub.send();const heartbeat=setInterval(()=>sub.send(),15000);heartbeat.unref();const expiry=setTimeout(()=>res.end(),30*60000);expiry.unref();res.on('close',()=>{clearInterval(heartbeat);clearTimeout(expiry);streams.delete(sub)});sub.end=()=>res.end();}
 function start(){db.prepare(`UPDATE ${namespace}_submission_jobs SET status='scheduled' WHERE status='processing'`).run();if(delayMs===0)db.prepare(`UPDATE ${namespace}_submission_jobs SET due_at=?,next_attempt=NULL WHERE status='scheduled'`).run(now().toISOString());closed=false;timer=setInterval(()=>void tick().catch(error=>console.error('MU submission pilot:',error.message)),1000);timer.unref();return tick().catch(error=>console.error('MU submission recovery:',error.message));}
 return {state,mark,invalidate,tick,token,stream,start,close(){closed=true;clearInterval(timer);for(const sub of streams)sub.end();streams.clear();snapshotCache.clear();rangeCache.clear()},jobs,revision};
}
function registerMuSubmissionPilot(app,{reports,employees,autoStart=true,now,delayMs}){
 const services=new Map();
 function serviceFor(scope){
  const account=submissionAccount(scope);if(!account)return null;
  if(!services.has(account)){
   const service=createPilot({source:reports.financeSource,scope,now,delayMs,authorizeActor:(actor,kind)=>{
    if(!employees)return true;
    if(require('./serverOwners').isOwner(actor))return true;
    const row=employees.get().employees.find(row=>String(row.loginId||'').toLowerCase()===String(actor).toLowerCase());
    if(!row)return false;
    if(kind==='rechargeable'&&require('./hasRechargeDepartment').isDepartment(scope))return false;
    const key=kind==='rechargeable'?'report.recharge':'report.'+kind;
    return require('./roleAccountAccess').allows(row,scope,employees.get().accounts)&&require('../public/employee-permissions').allowed({...row,...scope},key);
   }});
   services.set(account,service);if(autoStart)service.start();
  }
  return services.get(account);
 }
 for(const account of submissionAccounts)serviceFor({station:'LAX',account});
 for(const scope of employees?.get().accounts||[])serviceFor({station:scope.station,account:scope.account});
 const auth=req=>{
  const ctx=reports.context(req.reportUser),account=submissionAccount(ctx.scope);
  if(!account||account!==(req.params.account||'MU'))fail('Submission dashboard is unavailable for this account.',403);
  const allowed={wwh:Boolean(ctx.permissions.wwh),da:Boolean(ctx.permissions.da),rechargeable:!require('./hasRechargeDepartment').isDepartment(ctx.scope)&&require('./hasRecharge').allowed(ctx.employee)};
  if(!Object.values(allowed).some(Boolean))fail('Report access denied.',403);
  return {ctx,allowed,service:serviceFor(ctx.scope)};
 };
 const handle=fn=>async(req,res)=>{try{await fn(req,res,auth(req))}catch(error){if(!res.headersSent)res.status(error.status||503).json({error:error.message});else res.end()}};
 const base='/has-report-api/submission-pilot';
 const paths=suffix=>[base+'/:month'+suffix,base+'/:account/:month'+suffix];
 const actor=req=>String(req.reportUser.email||req.reportUser.uid);
 app.get(paths('/state'),handle(async(req,res,{service,allowed})=>res.json(await service.state(req.params.month,allowed))));
 app.post(paths('/invalidate'),handle(async(req,res,{service,allowed})=>{
  if(!allowed[req.body.kind])fail('Report access denied.',403);
  res.json(await service.invalidate(req.params.month,actor(req)));
 }));
 app.post(paths('/mark'),handle(async(req,res,{service,allowed})=>{
  if(!allowed[req.body.kind])fail('You cannot submit this report.',403);
  res.json(await service.mark(req.params.month,req.body,actor(req)));
 }));
 app.get(paths('/live/updates'),handle(async(req,res,{service})=>{
  reportMonth(req.params.month);res.json({revision:service.token(req.params.month)});
 }));
 app.get(paths('/live/stream'),handle(async(req,res,{service})=>service.stream(req,res,req.params.month,()=>auth(req))));
 const attachments=registerAttachments(app,{db:reports.financeSource.database(),authorize:req=>{const result=auth(req);if(require('./hasRechargeDepartment').isDepartment(result.ctx.scope))fail('Choose an account under RH to upload or send attachments.',403);if(!require('./personalAccess').permitted(result.ctx.employee,'report.attachments',true))fail('Supporting attachment access denied.',403);return result;},accounts:[...services.keys()],onChange:(month,user,account)=>services.get(account).invalidate(month,user),autoStart,now});

 return {...services.get('MU'),close(){attachments.close();for(const service of services.values())service.close()}};
}
module.exports={createPilot,registerMuSubmissionPilot,wwhMissing,daMissing};
