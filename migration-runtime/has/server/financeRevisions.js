const {randomUUID}=require('node:crypto'),groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions'),{fail}=require('./financeStore');
const titles={wwh:'WWH Report',da:'DA Report',rechargeable:'Rechargeable Hours'};
const emailOK=value=>typeof value==='string'&&/^[^\s<>@\r\n]+@[^\s<>@\r\n]+\.[^\s<>@\r\n]+$/.test(value);
const recipient=e=>[e.companyEmail,e.loginId].map(v=>String(v||'').trim().toLowerCase()).find(emailOK)||'';
async function sendEmail(message){
 const {gmail,userId,sender}=require('./hasPbbGmail').getClient();
 const found=await gmail.users.messages.list({userId,q:'in:sent to:'+message.to+' subject:"'+message.subject.replace(/["\\]/g,'')+'"',maxResults:10},{timeout:30000});
 for(const candidate of found.data.messages||[]){const result=await gmail.users.messages.get({userId,id:candidate.id,format:'metadata',metadataHeaders:['To','Subject']},{timeout:30000}),headers=Object.fromEntries((result.data.payload?.headers||[]).map(h=>[h.name.toLowerCase(),h.value]));if(String(headers.to||'').toLowerCase().includes(message.to.toLowerCase())&&String(headers.subject||'')===message.subject)return candidate.id;}
 const raw=require('./emailTemplate').mime({...message,sender}),result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});if(!result.data.id)throw Error('No email delivery acknowledgement.');return result.data.id;
}
function createFinanceRevisions({db,store,employees,push=require('./approvalPush').getPushService(db),now=()=>new Date(),send=sendEmail,intervalMs=30000}){
 db.exec(`CREATE TABLE IF NOT EXISTS finance_revision_requests(id TEXT PRIMARY KEY,submission_id TEXT NOT NULL,event_count INTEGER NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL,resolved_by TEXT,UNIQUE(submission_id,event_count));
 CREATE TABLE IF NOT EXISTS finance_revision_mail(id TEXT PRIMARY KEY,request_id TEXT NOT NULL,employee_id TEXT NOT NULL,recipient TEXT NOT NULL,data TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_at TEXT NOT NULL,lease_until TEXT,message_id TEXT,error TEXT,UNIQUE(request_id,recipient));
 CREATE TABLE IF NOT EXISTS finance_revision_notices(id TEXT PRIMARY KEY,request_id TEXT NOT NULL,employee_id TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,url TEXT NOT NULL,at TEXT NOT NULL,read_at TEXT,UNIQUE(request_id,employee_id));`);
 db.exec('CREATE TABLE IF NOT EXISTS finance_revision_targets(request_id TEXT PRIMARY KEY,targets TEXT NOT NULL)');
 const people=()=>employees.get().employees.filter(e=>!e.mergedInto&&!e.accountDisabled);
 const managers=row=>people().filter(e=>positions.normalize(e.position)==='Business Manager'&&groups.belongs(e,row));
 const request=id=>db.prepare('SELECT * FROM finance_revision_requests WHERE id=?').get(id);
 const current=r=>r&&!r.resolved_by&&!store.withdrawn(r.submission_id)&&db.prepare('SELECT status FROM finance_review_events WHERE submission_id=? ORDER BY id DESC LIMIT 1').get(r.submission_id)?.status==='revision-requested';
 const url=row=>'/has-report?kind='+row.kind+'&month='+row.month+'&station='+encodeURIComponent(row.station)+'&account='+encodeURIComponent(row.account);
 function delivery(id){const rows=db.prepare('SELECT status FROM finance_revision_mail WHERE request_id=?').all(id);return {total:rows.length,sent:rows.filter(r=>r.status==='sent').length,pending:rows.filter(r=>r.status!=='sent'&&r.status!=='cancelled').length,cancelled:rows.filter(r=>r.status==='cancelled').length};}
 function create(row,reason,actor,expectedEvent,inputTargets=[],currentSnapshot,workbook=[]){return db.transaction(()=>{
  if(!Array.isArray(inputTargets))fail('Choose valid report cells.');
  const snapshot=currentSnapshot||JSON.parse(row.snapshot),math=require('../public/has-report-math');
  const calculated=inputTargets.length&&snapshot.cells?(snapshot.calculated||math.calculate(snapshot.cells)):{};
  const targets=inputTargets.map(target=>{
   const address=target?.address;
   if(row.kind==='rechargeable'){
    const field=workbook.find(page=>page.name===target?.sheet)?.fields.find(field=>field.address===address);
    if(!field)fail('Choose a field in this submitted Recharge report.');
    return {...field};
   }
   if(!['da','wwh'].includes(row.kind)||typeof address!=='string'||!/^[A-Z]{1,3}[1-9]\d{0,4}$/.test(address)||!snapshot.cells?.[address])fail('Choose a cell in this submitted report.');
   const rowNumber=Number(address.match(/\d+$/)[0]),column=address.match(/^[A-Z]+/)[0];
   if(snapshot.financeRows&&!snapshot.financeRows.includes(rowNumber))fail('Choose a cell in the selected reporting period.');
   const day=snapshot.days?.find(day=>rowNumber>=day.start&&rowNumber<=day.end);
   const week=row.kind==='wwh'&&rowNumber>=5&&rowNumber<=10?rowNumber-4:null;
   const cell=snapshot.cells[address];
   return {address,day:day?.day??null,dayOffset:day?rowNumber-day.start:null,week,column,label:require('../public/report-cell-label')(snapshot,address),value:math.format(cell.formula?calculated[address]:cell.value,cell)};
  });
  if(new Set(targets.map(target=>(target.sheet||'')+':'+target.address)).size!==targets.length)fail('Each report cell can be selected once.');
  if(typeof reason!=='string'||!reason.trim()||reason.length>2000)fail('Explain the requested revision (up to 2,000 characters).');
  if(store.withdrawn(row.id))fail('This submission was cancelled. Refresh the report list.',409);
  const scopePeriod=JSON.parse(row.snapshot).reportingPeriod?.week||0,latest=store.report(row,row.month,row.kind).versions.filter(v=>(v.reportingPeriod?.week||0)===scopePeriod).at(-1);if(latest?.id!==row.id)fail('A newer submission is available. Refresh before requesting a revision.',409);
  const prior=db.prepare('SELECT * FROM finance_revision_requests WHERE submission_id=? ORDER BY event_count DESC LIMIT 1').get(row.id);
  if(current(prior)){const comparable=values=>JSON.stringify(values.map(({label,...target})=>target));const savedTargets=JSON.parse(db.prepare('SELECT targets FROM finance_revision_targets WHERE request_id=?').get(prior.id)?.targets||'[]');if(prior.reason===reason.trim()&&prior.event_count===expectedEvent+1&&comparable(savedTargets)===comparable(targets))return {ok:true,id:prior.id,delivery:delivery(prior.id)};fail('This report already has an open revision request.',409);}
  const recipients=managers(row).map(e=>({e,to:recipient(e)}));if(!recipients.length||recipients.some(r=>!r.to))fail('Set a valid Business Manager email for this account before sending the revision request.',409);
  const version=store.review(row.id,'revision-requested',reason,actor,expectedEvent),id=randomUUID(),at=now().toISOString(),label=titles[row.kind],period=row.kind==='rechargeable'?null:JSON.parse(row.snapshot).reportingPeriod,reference='REV-'+id.slice(0,8).toUpperCase(),subject=label+' revision requested - '+row.station+'/'+row.account+' - '+reference;
  db.prepare('INSERT INTO finance_revision_requests VALUES(?,?,?,?,?,?,NULL)').run(id,row.id,version.history.length,reason.trim(),actor,at);
  db.prepare('INSERT INTO finance_revision_targets VALUES(?,?)').run(id,JSON.stringify(targets));
  const accountName=(employees.get().accounts||[]).find(a=>groups.same(a,row))?.name||row.account;
  for(const {e,to} of recipients){
   const details=[...targets.map(target=>['Needs correction',target.label+' · Current value: '+target.value]),['Station',row.station],['Account',accountName+' ('+row.account+')'],['Report Type',label],['Reporting Period',row.month+(period?' · Week '+period.week+' · '+period.label:'')],['Requested By',actor],['Requested At',now().toLocaleString('en-US',{timeZone:'America/Los_Angeles'})+' PT']];
   const message={id:randomUUID(),to,subject,category:'REPORT CENTER / REQUEST REVISION',title:'A report needs your revision.',greeting:'Hello '+(e.nickname||e.name)+',',intro:'Finance has requested a revision to the report below. Please review the reason, update the report and click its revision icon in the Submission dashboard to resubmit.',details,reason:reason.trim(),url:'https://has-station.com'+url(row),button:'View Report',footer:'This notification was sent automatically to the Business Manager assigned to '+row.station+' / '+row.account+'.',text:[subject,...details.map(([k,v])=>k+': '+v),'Revision request: '+reason.trim(),'View Report: https://has-station.com'+url(row)].join('\n')};
   db.prepare('INSERT OR IGNORE INTO finance_revision_mail(id,request_id,employee_id,recipient,data,next_at) VALUES(?,?,?,?,?,?)').run(message.id,id,e.id,to,JSON.stringify(message),at);
   db.prepare('INSERT OR IGNORE INTO finance_revision_notices VALUES(?,?,?,?,?,?,?,NULL)').run(randomUUID(),id,e.id,label+' · Revision requested',row.station+' / '+row.account+(period?' · Week '+period.week:'')+' · '+reason.trim(),url(row),at);
   if(push&&db.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_accounts'").get())for(const {uid} of db.prepare('SELECT uid FROM employee_accounts WHERE employee_id=?').all(e.id))push.enqueue('finance_revision',id,'requested',uid,{notificationKey:'has_approval',type:'finance_revision',source:'finance_revision',requestId:id,approvalStage:'requested',station:row.station,account:row.account,title:label+' · Revision requested',body:row.station+' / '+row.account+' · '+reason.trim(),url:url(row)});
  }
  return {ok:true,id,delivery:delivery(id)};
 })();}
 function corrections(row,snapshot,workbook=[]){
  if(row.kind==='rechargeable'){
   const requests=db.prepare('SELECT t.targets,r.reason FROM finance_revision_requests r JOIN finance_revision_targets t ON t.request_id=r.id WHERE r.resolved_by=? ORDER BY r.at').all(row.id);
   return requests.flatMap(request=>JSON.parse(request.targets).flatMap(target=>{
    const field=workbook.find(page=>page.name===target.sheet)?.fields.find(field=>field.address===target.address);
    return field?[{...field,before:target.value,after:field.value,changed:field.value!==target.value,reason:request.reason}]:[];
   }));
  }
  if(!['da','wwh'].includes(row.kind)||!snapshot.cells)return [];
  const math=require('../public/has-report-math'),calculated=snapshot.calculated||math.calculate(snapshot.cells);
  const requests=db.prepare('SELECT t.targets,r.reason FROM finance_revision_requests r JOIN finance_revision_targets t ON t.request_id=r.id WHERE r.resolved_by=? ORDER BY r.at').all(row.id);
  return requests.flatMap(request=>JSON.parse(request.targets).flatMap(target=>{
   let address=target.address;
   if(row.kind==='da'&&target.day!=null){
    const day=snapshot.days?.find(day=>day.day===target.day);
    if(!day||day.start+target.dayOffset>day.end)return [];
    address=target.column+(day.start+target.dayOffset);
   }
   const cell=snapshot.cells[address];if(!cell)return [];
   const value=math.format(cell.formula?calculated[address]:cell.value,cell);
   return [{address,label:require('../public/report-cell-label')(snapshot,address),before:target.value,after:value,changed:value!==target.value,reason:request.reason}];
  }));
 }
 let running=false,closed=false;
 async function flush(){if(running||closed)return;running=true;try{for(const job of db.prepare("SELECT * FROM finance_revision_mail WHERE status NOT IN ('sent','cancelled') AND next_at<=? AND (lease_until IS NULL OR lease_until<=?) ORDER BY rowid LIMIT 10").all(now().toISOString(),now().toISOString())){
  const revision=request(job.request_id),submission=revision&&store.submission(revision.submission_id);
  if(!submission||!managers(submission).some(e=>e.id===job.employee_id&&recipient(e)===job.recipient)){db.prepare("UPDATE finance_revision_mail SET status='cancelled' WHERE id=?").run(job.id);continue;}
  const lease=new Date(+now()+120000).toISOString();if(!db.prepare("UPDATE finance_revision_mail SET status='sending',lease_until=? WHERE id=? AND (lease_until IS NULL OR lease_until<=?) AND status<>'sent'").run(lease,job.id,now().toISOString()).changes)continue;
  try{const messageId=await send({...JSON.parse(job.data),cc:require('./businessManagerMailCc').forAccount(people(),submission,job.recipient,JSON.parse(job.data).cc)});if(!messageId)throw Error('No delivery acknowledgement.');db.prepare("UPDATE finance_revision_mail SET status='sent',message_id=?,lease_until=NULL,error=NULL,attempts=attempts+1 WHERE id=?").run(String(messageId),job.id);}catch{db.prepare("UPDATE finance_revision_mail SET status='retry',next_at=?,lease_until=NULL,attempts=attempts+1,error='Email delivery is pending; automatic retry scheduled.' WHERE id=?").run(new Date(+now()+Math.min(3600000,30000*2**Math.min(job.attempts,7))).toISOString(),job.id);}
 }}finally{running=false;}}
 if(push)push.resolvers.set('finance_revision',(uid,id)=>{const r=request(id);if(!current(r))return null;const account=db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(uid);return account&&managers(store.submission(r.submission_id)).some(e=>e.id===account.employee_id)?{stage:'requested'}:null;});
 const timer=intervalMs?setInterval(()=>void flush().catch(()=>console.error('Report revision email retry failed.')),intervalMs):null;timer?.unref();
 return {create,corrections,delivery,flush,close(){closed=true;clearInterval(timer);push?.resolvers.delete('finance_revision');}};
}
function notices(db,employee){
 if(!employee||employee.accountDisabled||positions.normalize(employee.position)!=='Business Manager'||!db.prepare("SELECT 1 FROM sqlite_master WHERE name='finance_revision_notices'").get())return [];
 return db.prepare('SELECT n.id,n.title,n.body,n.url,n.at,n.read_at AS readAt,s.station,s.account FROM finance_revision_notices n JOIN finance_revision_requests r ON r.id=n.request_id JOIN finance_submissions s ON s.id=r.submission_id WHERE n.employee_id=? AND r.resolved_by IS NULL ORDER BY n.at DESC LIMIT 100').all(employee.id).filter(row=>groups.belongs(employee,row)).map(({station,account,...row})=>row);
}
module.exports={createFinanceRevisions,notices};
