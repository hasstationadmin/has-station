const owners=require('./serverOwners'),{catalogFrom}=require('./financeDemo'),{openFinanceStore,TYPES,fail}=require('./financeStore');
const {normalize}=require('../public/employee-positions');
const {accounts:accountAccess}=require('./roleAccountAccess');
const financeLeadership=new Set(['General Manager','Interim General Manager','Regional Manager','President','CFO','Senior Vice President Commercial','Vice President of Operations','Senior Vice President Human Resources']);
const MIME={xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',txt:'text/plain',csv:'text/csv'};
function uploadedFiles(input=[]){if(!Array.isArray(input)||input.length>10)fail('Attach up to 10 files.');let total=0,originals=0;return input.map(file=>{if(!file||!['original','attachment'].includes(file.category))fail('Invalid file category.');if(typeof file.name!=='string'||file.name.length>180||/[\x00-\x1f\\/]/.test(file.name))fail('Invalid attachment filename.');const ext=file.name.split('.').at(-1).toLowerCase();if(!MIME[ext]||file.category==='original'&&ext!=='xlsx')fail('Original reports must be XLSX. Supporting files may be PDF, PNG, JPG, XLSX, CSV or TXT.');if(typeof file.content!=='string'||!file.content.length||file.content.length>9e6||!/^[A-Za-z0-9+/]*={0,2}$/.test(file.content))fail('Invalid attachment content.');const content=Buffer.from(file.content,'base64');if(content.toString('base64')!==file.content)fail('Invalid attachment encoding.');total+=content.length;if(total>6*1024*1024)fail('Attached files must total 6 MB or less.');if(file.category==='original'&&++originals>1)fail('Choose one original report.');const valid=ext==='xlsx'?content.subarray(0,2).toString()==='PK':ext==='pdf'?content.subarray(0,5).toString()==='%PDF-':ext==='png'?content.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):['jpg','jpeg'].includes(ext)?content[0]===255&&content[1]===216:true;if(!valid)fail('The file content does not match its extension.');return {category:file.category,name:file.name,mime:MIME[ext],content};});}
function registerFinance(app,{employees,profiles,authenticate,reports,revisionSend,revisionIntervalMs}){
 const source=reports.financeSource,db=source.database(),store=openFinanceStore(db);
 const updates=require('./financeLiveUpdates').createFinanceLiveUpdates({db,source,store});
 const revisions=require('./financeRevisions').createFinanceRevisions({db,store,employees,send:revisionSend,intervalMs:revisionIntervalMs});
 const {createAttachments,submissionAccounts,submissionAccount}=require('./muReportAttachments');
 const supportingByAccount=new Map(submissionAccounts.map(account=>[account,createAttachments({db,account})]));
 function supportingFor(scope){
  const account=submissionAccount(scope);if(!account)return null;
  if(!supportingByAccount.has(account))supportingByAccount.set(account,createAttachments({db,account}));
  return supportingByAccount.get(account);
 }
 const handle=fn=>async(req,res)=>{try{await fn(req,res);}catch(error){if(!error.status)console.error('Finance:',error.message);res.status(error.status||500).json({error:error.status?error.message:'Finance is temporarily unavailable. Please retry.'});}};
 function recordCompletedDownload(req,res,record){
  if(req.method!=='GET'||req.financeUser?.previewEmployeeId)return;
  res.once('finish',()=>{
   if(res.statusCode!==200)return;
   try{record()}catch(error){console.error('Finance download record:',error.message)}
  });
 }
 const user=req=>String(req.financeUser?.email||req.reportUser?.email||'').trim().toLowerCase();
 function authorization(user){
  if(owners.isOwner(user))return {canAccess:true,canManage:true,stations:null,operationScopes:null};
  const employee=profiles?.linked(user);
  if(!employee||employee.accountDisabled)return {canAccess:false,canManage:false,stations:[]};
  const operationScopes=require('./personalAccess').scopes(employee,'finance.operate')||[];
  if(normalize(employee.position)==='Accounts Receivable')return {canAccess:true,canManage:operationScopes.length>0,stations:null,accounts:null,operationScopes};
  if(!(require('./personalAccess').configured(employee)?require('./personalAccess').scopes(employee,'finance.access')?.length:financeLeadership.has(normalize(employee.position))))return {canAccess:false,canManage:false,stations:[]};
  const known=catalogFrom(employees).flatMap(station=>station.accounts.map(account=>({station:station.code,account:account.code})));
  const stations=[...new Set(accountAccess(employee,known).map(scope=>scope.station))].sort();
  const personalScopes=require('./personalAccess').scopes(employee,'finance.access');
  return {canAccess:true,canManage:operationScopes.length>0,stations,accounts:personalScopes,operationScopes};
 }
 const canOperate=(req,scope)=>req.financeAccess.operationScopes===null||req.financeAccess.operationScopes?.some(value=>value.station===scope.station&&value.account===scope.account)===true;
 const requireOperate=(req,scope)=>{if(!canOperate(req,scope))fail('Finance Operate permission is required for this account.',403);};
 const directory=req=>catalogFrom(employees).filter(station=>req.financeAccess.stations===null||req.financeAccess.stations.includes(station.code)).map(station=>({...station,accounts:station.accounts.filter(account=>!req.financeAccess.accounts||req.financeAccess.accounts.some(scope=>scope.station===station.code&&scope.account===account.code)).map(account=>({...account,canOperate:canOperate(req,{station:station.code,account:account.code})}))})).filter(station=>station.accounts.length);
 function submissionToken(stations,accounts){
  return archiveToken(stations,accounts)+':'+updates.changeToken(stations,accounts);
 }
 function archiveToken(stations,accounts){
  if(accounts){if(!accounts.length)return '0:0';const filter=accounts.map(()=>'(station=? AND account=?)').join(' OR '),row=db.prepare('SELECT COUNT(*) AS count,MAX(rowid) AS last FROM finance_submissions WHERE '+filter).get(...accounts.flatMap(scope=>[scope.station,scope.account]));return String(row.count)+':'+String(row.last||0);}
  if(stations?.length===0)return '0:0';
  const filter=stations===null?'':' WHERE station IN ('+stations.map(()=>'?').join(',')+')';
  const row=db.prepare('SELECT COUNT(*) AS count,MAX(rowid) AS last FROM finance_submissions'+filter).get(...(stations||[]));
  return String(row.count)+':'+String(row.last||0);
 }
 function scope(req){const s={station:req.query.station||req.body?.station,account:req.query.account||req.body?.account};if(!directory(req).some(x=>x.code===s.station&&x.accounts.some(a=>a.code===s.account)))fail('Choose a configured station and account.',404);return s;}
 function month(req){const m=req.query.month||req.body?.month;if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(m||'')||+m.slice(0,4)<2026)fail('Choose a month from 2026 onward.');return m;}
 function kind(req){const k=req.query.kind||req.body?.kind||req.params.kind;if(!TYPES.includes(k))fail('Unknown report type.',404);return k;}
 function submission(req,id){const row=store.submission(id);if(!row||store.withdrawn(id)||!directory(req).some(s=>s.code===row.station&&s.accounts.some(a=>a.code===row.account)))fail('Submission not found.',404);return row;}
 const {periods,filterReport,monthlyActive}=require('./financePeriods');
 const periodsFor=async(s,m)=>periods(await require('./hasReports').template('wwh',m,s));
 async function selectedPeriod(req,s,m){const list=await periodsFor(s,m);if(!req.query.week||req.query.week==='all')return {monthlyActive:monthlyActive(m,list)};const value=String(req.query.week);if(!/^[1-6]$/.test(value))fail('Choose a valid reporting week.');const period=list.find(p=>p.week===Number(value));if(!period)fail('This reporting week does not exist in the selected month.');return {...period,monthlyActive:monthlyActive(m,list,period)};}
 const reportStatus=r=>r.deferredMonthly?'not-applicable':store.status(r);

 const accountReports=(s,m,p)=>Object.fromEntries(TYPES.map(k=>[k,filterReport(store.report(s,m,k),p)]));
 app.use('/finance-api',async(req,res,next)=>{res.set('Cache-Control','private, no-store');try{req.financeUser=req.loginUser||await authenticate(req);req.financeAccess=authorization(req.financeUser);next();}catch{res.status(401).json({error:'Please sign in to continue.'});}});
 app.get('/finance-api/access',(req,res)=>res.json({canAccess:req.financeAccess.canAccess,canManage:req.financeAccess.canManage,operationScopes:req.financeAccess.operationScopes,mode:'live',phase:2}));
 // Existing shared navigation continues to use the original access-check URL.
 app.get('/finance-demo-api/access',handle(async(req,res)=>{const login=req.loginUser||await authenticate(req).catch(()=>null);if(!login)return res.status(401).json({error:'Please sign in to continue.'});res.json({canAccess:authorization(login).canAccess,mode:'live',phase:2});}));
 app.use('/finance-api',(req,res,next)=>{
  if(!req.financeAccess.canAccess)return res.status(403).json({error:'You do not have access to Finance.'});
  if(!req.financeAccess.canManage&&!['GET','HEAD'].includes(req.method))return res.status(403).json({error:'Finance management access is required.'});
  next();
 });
 app.get('/finance-api/catalog',handle(async(req,res)=>res.json({mode:'live',stations:directory(req)})));
 app.get('/finance-api/accounts',handle(async(req,res)=>{const m=month(req),station=req.query.station;if(!directory(req).some(s=>s.code===station))fail('Station not found.',404);const first=directory(req).find(s=>s.code===station).accounts[0],period=first?await selectedPeriod(req,{station,account:first.code},m):null;const accounts=directory(req).find(s=>s.code===station).accounts.map(a=>{const s={station,account:a.code},reports=accountReports(s,m,period);return {...a,overall:store.overall(reports),reviewed:store.overall(reports)==='submitted'&&TYPES.filter(k=>reports[k].required!==false).every(k=>reports[k].versions.at(-1)?.reviewed),reports:Object.fromEntries(TYPES.map(k=>[k,{state:reportStatus(reports[k]),...store.requirement(s,m,k),version:reports[k].versions.at(-1)||null}]))};});res.json({station,month:m,accounts,submissionToken:submissionToken(req.financeAccess.stations,req.financeAccess.accounts)});}));
 app.get('/finance-api/periods',handle(async(req,res)=>{const m=month(req),station=req.query.station,configured=directory(req).find(s=>s.code===station)?.accounts,first=configured?.[0];if(!first)fail('Station not found.',404);const known=new Set(configured.map(a=>a.code)),received=db.prepare('SELECT account,submitted_at,snapshot FROM finance_submissions WHERE station=? AND month=? AND NOT EXISTS(SELECT 1 FROM finance_submission_withdrawals w WHERE w.submission_id=finance_submissions.id)').all(station,m).filter(row=>known.has(row.account)),today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Los_Angeles'});const list=(await periodsFor({station,account:first.code},m)).map(p=>{const submittedCount=received.filter(row=>{const target=JSON.parse(row.snapshot).reportingPeriod;if(target)return target.month===m&&target.week===p.week;const date=new Date(row.submitted_at).toLocaleDateString('en-CA',{timeZone:'America/Los_Angeles'});return date.slice(0,7)===m&&+date.slice(8)>=p.from&&+date.slice(8)<=p.to}).length;return {...p,submittedCount,hasReports:submittedCount>0,started:m+'-'+String(p.from).padStart(2,'0')<=today}});res.json({periods:list,basis:'Submission date in America/Los_Angeles; Rechargeable Hours remains monthly.'});}));
 app.get('/finance-api/report',handle(async(req,res)=>{const s=scope(req),m=month(req),k=kind(req),period=await selectedPeriod(req,s,m),report=filterReport(store.report(s,m,k),period);res.json({...report,state:reportStatus(report)});}));
 app.get('/finance-api/versions/:id',handle(async(req,res)=>{const row=submission(req,req.params.id),live=await updates.view(row);req.financeAccess=authorization(req.financeUser);submission(req,row.id);res.json({...store.version(row),scope:{station:row.station,account:row.account},month:row.month,kind:row.kind,...live,revisionCorrections:revisions.corrections(row,live.snapshot)});}));
 app.get('/finance-api/files/:id',handle(async(req,res)=>{let file=store.file(req.params.id);if(!file)fail('File not found.',404);const row=submission(req,file.submission_id);file=await updates.file(row,file);req.financeAccess=authorization(req.financeUser);submission(req,row.id);res.set('X-Content-Type-Options','nosniff').type(file.mime).attachment(file.name);if(req.query.preview==='1'&&['application/pdf','image/png','image/jpeg','text/plain'].includes(file.mime)){res.set('Content-Disposition','inline');res.set('Content-Security-Policy',"sandbox; default-src 'none'");}if(req.query.preview!=='1')recordCompletedDownload(req,res,()=>store.recordDownload(file.id));res.send(file.content);}));
 app.post('/finance-api/versions/:id/review',handle(async()=>{fail('Review is no longer used. Submission status is automatic.',410)}));
 app.get('/finance-api/supporting',handle(async(req,res)=>{const s=scope(req),m=month(req);res.json({files:supportingFor(s)?.list(m).files||[]})}));
 app.get('/finance-api/supporting/:slot',handle(async(req,res)=>{
  const s=scope(req),m=month(req);
  const supporting=supportingFor(s);
  if(!supporting)fail('Attachment not found.',404);
  const file=supporting.get(m,req.params.slot);
  if(req.query.id&&file.id!==req.query.id)fail('This attachment was replaced. Refresh and try again.',409);
  const fromOthers=req.query.view==='others'&&req.query.id===file.id;
  recordCompletedDownload(req,res,()=>supporting.recordFinanceDownload(file.id,{fromOthers}));
  res.type('application/octet-stream').attachment(file.name).set('X-Content-Type-Options','nosniff');
  res.sendFile(file.path,{acceptRanges:false,cacheControl:false},error=>{
   if(!error||res.destroyed)return;
   if(res.headersSent)res.destroy(error);
   else res.status(error.status||500).json({error:'The attachment could not be downloaded.'});
  });
 }));
 app.post('/finance-api/versions/:id/request-revision',handle(async(req,res)=>{const target=submission(req,req.params.id);requireOperate(req,target);if(req.financeUser.previewEmployeeId)fail('Employee view is read-only.',403);let snapshot,workbook=[];if(req.body.targets?.length){const view=await updates.view(target);if(JSON.stringify(view.sourceRevisions)!==JSON.stringify(req.body.sourceRevisions))fail('The report changed. Refresh before selecting a cell for revision.',409);snapshot=view.snapshot;if(target.kind==='rechargeable'){const files=store.version(target).files,file=files.find(f=>f.category==='generated')||files.find(f=>f.category==='original');if(!file)fail('The submitted workbook is unavailable.',404);workbook=await require('./financeWorkbook').workbookPages(await updates.file(target,store.file(file.id)),target.month);const latest=await updates.view(target);if(JSON.stringify(latest.sourceRevisions)!==JSON.stringify(view.sourceRevisions))fail('The report changed. Refresh before selecting a field for revision.',409);}requireOperate(req,submission(req,target.id));}const result=revisions.create(target,req.body.reason,user(req),req.body.expectedEvent,req.body.targets,snapshot,workbook);await revisions.flush();res.json({...result,delivery:revisions.delivery(result.id)});}));
 app.post('/finance-api/versions/:id/reviewed',handle(async(req,res)=>{const target=submission(req,req.params.id);requireOperate(req,target);if(store.version(target).status==='revision-requested')fail('Wait for the revised report to be resubmitted before reviewing.',409);if(typeof req.body.reviewed!=='boolean')fail('Choose the reviewed marker.');res.json(await updates.review(target,req.body.reviewed,user(req),req.body.expectedEvent,req.body.sourceRevisions,()=>{req.financeAccess=authorization(req.financeUser);requireOperate(req,submission(req,target.id));}));}));
 app.post('/finance-api/requirements',handle(async(req,res)=>{const s=scope(req),m=month(req);requireOperate(req,s);store.configure(s,m,req.body.rules,user(req));res.json({ok:true});}));

 app.get('/finance-api/versions/:id/sheets',handle(async(req,res)=>{const row=submission(req,req.params.id);if(row.kind!=='rechargeable')fail('Worksheet tabs are available for Rechargeable Hours.',400);const files=store.version(row).files,file=files.find(f=>f.category==='generated')||files.find(f=>f.category==='original');if(!file)fail('The submitted workbook is unavailable.',404);const pages=await require('./financeWorkbook').workbookPages(await updates.file(row,store.file(file.id)),row.month);req.financeAccess=authorization(req.financeUser);submission(req,req.params.id);res.json({fileId:file.id,sheets:pages.map(({index,name,width,height})=>({index,name,width,height}))});}));
 app.get('/finance-api/versions/:id/sheets/:index',handle(async(req,res)=>{const row=submission(req,req.params.id);if(row.kind!=='rechargeable')fail('Worksheet tabs are available for Rechargeable Hours.',400);const files=store.version(row).files,file=files.find(f=>f.category==='generated')||files.find(f=>f.category==='original');if(!file)fail('The submitted workbook is unavailable.',404);if(!/^\d+$/.test(req.params.index))fail('Worksheet not found.',404);const pages=await require('./financeWorkbook').workbookPages(await updates.file(row,store.file(file.id)),row.month),page=pages[Number(req.params.index)];req.financeAccess=authorization(req.financeUser);submission(req,req.params.id);if(!page)fail('Worksheet not found.',404);res.json({...page,revisionCorrections:revisions.corrections(row,{},pages).filter(target=>target.sheet===page.name)});}));

 app.get('/finance-api/events',handle(async(req,res)=>{res.set({'Content-Type':'text/event-stream','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();const accessKey=JSON.stringify([req.financeAccess.stations,req.financeAccess.accounts,req.financeAccess.operationScopes]),token=()=>submissionToken(req.financeAccess.stations,req.financeAccess.accounts);let last=token();res.write('event: ready\ndata: '+JSON.stringify({token:last})+'\n\n');const timer=setInterval(()=>{try{const access=authorization(req.financeUser);if(!access.canAccess||JSON.stringify([access.stations,access.accounts,access.operationScopes])!==accessKey){res.end();return}const current=token();if(current!==last){last=current;res.write('event: submissions\ndata: '+JSON.stringify({token:last})+'\n\n')}else res.write(': keepalive\n\n')}catch{res.end()}},5000);timer.unref();const expiry=setTimeout(()=>res.end(),45*60000);expiry.unref();res.on('close',()=>{clearInterval(timer);clearTimeout(expiry)}); }));
 return {store,revisions,close:()=>revisions.close()};
}
module.exports={registerFinance,uploadedFiles};
