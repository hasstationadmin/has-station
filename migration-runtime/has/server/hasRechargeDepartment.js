const {createAttachments,submissionAccount,attachmentTable}=require('./muReportAttachments');
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const isDepartment=scope=>scope?.station==='LAX'&&['CBS','OPS'].includes(scope.account);
const caches=new WeakMap();
function stores(db){if(!caches.has(db))caches.set(db,new Map());return caches.get(db);}
function store(db,account){const cache=stores(db);if(!cache.has(account))cache.set(account,createAttachments({db,account}));return cache.get(account);}
function draftAccount(scope){return 's_'+Buffer.from(JSON.stringify(['department-recharge',scope.station,scope.account,scope.rechargeAccount])).toString('hex');}
function draftInfo(db,scope,month){const account=draftAccount(scope),table=attachmentTable(account);const files=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)?store(db,account).list(month).files:[];return {files,token:JSON.stringify(files.map(file=>[file.slot,file.id]))};}
function targets(scope,accounts){return isDepartment(scope)?[...new Set(accounts.filter(a=>a.station==='LAX'&&!['CBS','OPS','HQ'].includes(a.account)).map(a=>a.account))].sort():[];}
function context(c,target,accounts){if(!target)return c;if(!isDepartment(c.scope)||!targets(c.scope,accounts).includes(target))fail('Choose a configured LAX account for this department.',403);return {...c,scope:{...c.scope,rechargeAccount:target}};}
function status(saved,scope,month,db){
 let last=saved.departmentSubmission;
 if(!last&&db&&month&&isDepartment(scope)&&scope.rechargeAccount){const target=store(db,submissionAccount({station:'LAX',account:scope.rechargeAccount})),file=target.list(month).files.find(file=>file.slot===(scope.account==='CBS'?6:7));if(file)last={revision:saved.updatedAt&&saved.updatedAt>file.uploadedAt?null:saved.revision,at:file.uploadedAt,target:scope.rechargeAccount,id:file.id};}
 if(!last||last.target!==scope.rechargeAccount)return null;const attachmentToken=db&&month?draftInfo(db,scope,month).token:last.attachmentToken||'[]';return {...last,status:last.revision===saved.revision&&(last.attachmentToken||'[]')===attachmentToken?'sent':'changed'};
}
function totalColumns(saved,scope,totals){const columns=Array(12).fill(0);for(const day of Object.values(totals(saved.entries||[],scope)))day.forEach((hours,i)=>columns[i]+=Number(hours)||0);return columns;}
function register(app,{auth,recheck,read,key,database,handler,workbook,sharedScheduledTimes,rolesFor,accounts=()=>[],totals}){
 const selected=req=>{const c=auth(req);if(!isDepartment(c.scope)||!c.scope.rechargeAccount)fail('Select an account first.');return c;};
 const attachmentAuth=req=>{const c=selected(req);if(!c.employee.reportAdmin&&!require('./personalAccess').permitted(c.employee,'report.attachments',true))fail('Supporting attachment access denied.',403);return c;};
 app.get('/has-report-api/rechargeable/:month/accounts',handler(async(req,res)=>{
  const c=auth(req);if(!isDepartment(c.scope))fail('This dashboard is for LAX / CBS and LAX / OPS.',403);const month=req.params.month,rows=[];
  for(const account of targets(c.scope,accounts())){const scope={...c.scope,rechargeAccount:account},saved=read(scope,'rechargeable',month),columns=totalColumns(saved,scope,totals),draft=draftInfo(database(),scope,month),reportReady=columns.some(value=>Math.abs(value)>=0.005);if(!reportReady&&!draft.files.length)continue;rows.push({account,revision:saved.revision,totals:columns,total:columns.reduce((sum,value)=>sum+value,0),reportReady,attachments:draft.files.length,attachmentToken:draft.token,submission:status(saved,scope,month,database())});}
  recheck(req,c);res.json({month,scope:{station:c.scope.station,account:c.scope.account},availableAccounts:targets(c.scope,accounts()),accounts:rows});
 }));
 const base='/has-report-api/rechargeable/:month/attachments';
 app.get(base,handler(async(req,res)=>{const c=attachmentAuth(req),draft=store(database(),draftAccount(c.scope));res.json({...draft.list(req.params.month),attachmentToken:draftInfo(database(),c.scope,req.params.month).token});}));
 app.put(base+'/:slot',handler(async(req,res)=>{const c=attachmentAuth(req);if(!req.is('application/octet-stream'))fail('Upload the original file as binary data.',415);let name;try{name=decodeURIComponent(req.get('X-Attachment-Name')||'');}catch{fail('Invalid file name.');}const draft=store(database(),draftAccount(c.scope));const result=await draft.upload(req.params.month,req.params.slot,name,req,{length:req.get('Content-Length')===undefined?undefined:Number(req.get('Content-Length')),actor:String(req.reportUser.email||req.reportUser.uid),validate:()=>{attachmentAuth(req);recheck(req,c);}});res.json({...result,attachmentToken:draftInfo(database(),c.scope,req.params.month).token});}));
 app.get(base+'/:slot',handler(async(req,res)=>{const c=attachmentAuth(req),slot=Number(req.params.slot);if(!Number.isInteger(slot)||slot<1||slot>5)fail('Choose one of the five attachment slots.');const file=store(database(),draftAccount(c.scope)).get(req.params.month,slot);res.type('application/octet-stream').attachment(file.name).set('X-Content-Type-Options','nosniff').set('Cache-Control','private, no-store').sendFile(file.path);}));
 app.delete(base+'/:slot',handler(async(req,res)=>{const c=attachmentAuth(req),draft=store(database(),draftAccount(c.scope));res.json(await draft.remove(req.params.month,req.params.slot,String(req.reportUser.email||req.reportUser.uid)));}));
 app.post('/has-report-api/rechargeable/:month/submit',handler(async(req,res)=>{
  const c=selected(req),month=req.params.month,db=database(),saved=read(c.scope,'rechargeable',month),draft=draftInfo(db,c.scope,month),hasHours=totalColumns(saved,c.scope,totals).some(value=>Math.abs(value)>=0.005);
  if(!hasHours&&!draft.files.length)fail('Add Recharge hours or attachments for this account first.');
  if(draft.files.length)attachmentAuth(req);
  if(saved.revision!==req.body.revision||req.body.attachmentToken!==undefined&&req.body.attachmentToken!==draft.token)fail('The report or attachments changed. Refresh before sending.',409);
  const validate=()=>{recheck(req,c);if(draft.files.length)attachmentAuth(req);if(read(c.scope,'rechargeable',month).revision!==saved.revision||draftInfo(db,c.scope,month).token!==draft.token)fail('The report or attachments changed. Refresh before sending.',409);};
  const target={station:'LAX',account:c.scope.rechargeAccount},targetStore=store(db,submissionAccount(target)),reportSlot=c.scope.account==='CBS'?6:7,firstSlot=c.scope.account==='CBS'?8:13,name=`LAX_${target.account}_${c.scope.account}_Recharge_${month}.xlsx`,items=[];
  if(hasHours){const book=await workbook(month,c.scope,saved.entries||[],saved.dayFlights||{},saved.roleLabels||rolesFor(c.scope),sharedScheduledTimes(saved),saved.dayScheduledTimes||{},saved.summaryFormats||{});items.push({slot:reportSlot,name,content:await require('./hasReportLayout').exportWorkbook(book,book.worksheets[0].name)});}
  for(const file of draft.files){const original=store(db,draftAccount(c.scope)).get(month,file.slot);items.push({slot:firstSlot+file.slot-1,name:file.name,path:original.path});}
  let current;await targetStore.replaceManaged(month,[reportSlot,...Array.from({length:5},(_,i)=>firstSlot+i)],items,{actor:String(req.reportUser.email||req.reportUser.uid),validate,commit:published=>{
   const now=published[0].uploadedAt,last={revision:saved.revision,at:now,by:c.employee.nickname||c.employee.name||String(req.reportUser.email||req.reportUser.uid),target:target.account,id:published.find(file=>file.slot===reportSlot)?.id||null,attachmentToken:draft.token,attachments:draft.files.length};current={...read(c.scope,'rechargeable',month),departmentSubmission:last};db.prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(c.scope),'rechargeable',month,JSON.stringify(current));
  }});
  res.json({ok:true,message:`Sent ${c.scope.account} RH and ${draft.files.length} attachment${draft.files.length===1?'':'s'} to LAX / ${target.account} · Others.`,target,name:hasHours?name:null,departmentSubmission:status(current,c.scope,month,db)});
 }));
}
module.exports={isDepartment,targets,context,status,register};
