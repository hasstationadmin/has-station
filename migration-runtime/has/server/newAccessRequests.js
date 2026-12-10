const accounts=require('../public/employee-account-groups');
const positions=require('../public/employee-positions');
const {LOGIN_ID_ADMIN_EMAILS,ADMIN_EMAILS}=require('./employees');
const normalize=value=>String(value||'').trim().toLowerCase();
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};

function createNewAccessStore({employees,profiles,accountWelcome,now=()=>new Date()}){
 const db=employees.db;
 db.exec('CREATE TABLE IF NOT EXISTS new_access_requests(id TEXT PRIMARY KEY,data TEXT NOT NULL)');
 const employee=user=>{const linked=profiles.linked(user),e=require('./personalAccess').configured(linked)?require('./workspaceScope').reportActor(employees,profiles,user):linked;if(!e?.name)fail('Link your employee profile first.',403);return e;};
 const owner=(user,e)=>LOGIN_ID_ADMIN_EMAILS.has(normalize(user.email))||LOGIN_ID_ADMIN_EMAILS.has(normalize(e.loginId));
 const administrator=(user,e)=>ADMIN_EMAILS.has(normalize(user.email))||ADMIN_EMAILS.has(normalize(e.loginId))||e.isServerOwner;
 const canCreate=e=>require('../public/employee-permissions').allowed(e,'request.newAccess')&&!accounts.isHeadquarter(e);
 const get=id=>{const row=db.prepare('SELECT data FROM new_access_requests WHERE id=?').get(id);if(!row)fail('Request not found.',404);return JSON.parse(row.data);};
 const reviewer=(r,user,e)=>require('./personalAccess').permitted(e,'request.review',true,r.employee)&&(r.reviewerId?r.reviewerId===e.id:owner(user,e));
 const visible=(r,user,e)=>(require('./personalAccess').recordAllowed(e,'request.newAccess',r)||require('./personalAccess').recordAllowed(e,'request.review',r))&&r.status!=='deleted'&&(r.employee.id===e.id||administrator(user,e)||r.reviewerId===e.id||(r.history||[]).some(event=>event.action==='transfer'&&(event.employeeId===e.id||event.targetId===e.id)));
 const view=(r,user,e)=>{const welcome=accountWelcome?.summary(r.id,{includePassword:administrator(user,e)||r.employee.id===e.id});return ({...r,...(welcome?{welcomeEmail:welcome}:{}),employee:require('./requestEmployee')(r,employees),approvals:(r.approvals||[]).map(approval=>({...approval,...require('./requestPerson')(approval,employees)})),history:r.history.map(event=>({...event,...(event.action==='complete'&&welcome?{note:[event.note,welcome.status==='sent'?'Welcome email sent to '+welcome.email+(welcome.sentAt?' at '+new Date(welcome.sentAt).toLocaleString('en-US',{timeZone:'America/Los_Angeles'})+' PT':''):'Welcome email '+(welcome.status==='cancelled'?'cancelled':'pending delivery')+' for '+welcome.email,welcome.defaultPassword?'Default password: '+welcome.defaultPassword:''].filter(Boolean).join('\n')}:{}),...require('./requestPerson')(event,employees)})),viewerId:e.id,canEdit:r.status==='draft'&&r.employee.id===e.id,needsRevision:r.status==='draft'&&r.employee.id===e.id,canReview:r.status==='pending'&&r.automation?.status!=='processing'&&reviewer(r,user,e),canReviewCreation:r.automation?.status==='created'&&!r.creationReview&&administrator(user,e),canComplete:false,canDelete:r.status!=='deleted'&&(r.employee.id===e.id||administrator(user,e)),canRecall:(['approved','rejected'].includes(r.status)||r.status==='completed'&&r.autoCompleted)&&r.approvals?.at(-1)?.employeeId===e.id&&reviewer(r,user,e),reviewer:r.reviewerId?{id:r.reviewerId,name:r.reviewerName,position:r.reviewerPosition,...require('./requestPerson')({id:r.reviewerId},employees)}:undefined,reviewDraft:r.reviewDraft?.employeeId===e.id?r.reviewDraft:undefined,autoCompleteAt:null});};
 const read=(user,id)=>{autoComplete();const e=employee(user),r=get(id);if(!(require('./personalAccess').recordAllowed(e,'request.newAccess',r)||require('./personalAccess').recordAllowed(e,'request.review',r)))fail('Request account access denied.',403);if(!visible(r,user,e))fail('Request not found.',404);return view(r,user,e);};
 const put=r=>{db.prepare('INSERT OR REPLACE INTO new_access_requests VALUES(?,?)').run(r.id,JSON.stringify(r));return r;};
 const event=(r,e,action,label,note='')=>{const at=now().toISOString();r.updatedAt=at;r.history.push({employeeId:e.id,name:e.name,action,label,note,at});return at;};
 const autoComplete=db.transaction(()=>{
  let count=0;
  for(const row of db.prepare('SELECT data FROM new_access_requests').all()){
   const r=JSON.parse(row.data),approved=Date.parse(r.approvedAt);if(r.automation?.status==='processing'&&now().getTime()-Date.parse(r.automation.at)>180000){r.automation={status:'manual',at:now().toISOString(),reason:'Automatic account creation was interrupted. Review the account in Processing before retrying.'};r.revision++;put(r);}
   if(r.status!=='approved'||!Number.isFinite(approved))continue;
   r.completedAt=event(r,{id:'system',name:'System'},'complete','Completed automatically after approval','No requester confirmation required.');r.status='completed';r.autoCompleted=true;r.revision++;put(r);count++;
  }return count;
 });
 const cleanFields=(body,e)=>{
  const text=(value,label,max)=>{if(typeof value!=='string'||!value.trim()||value.trim().length>max||/[\x00-\x1f\x7f]/.test(value))fail('Enter a valid '+label+'.');return value.trim();};
  const name=text(body.name,'employee name',100),eid=text(body.eid,'EID',12),email=text(body.email,'Hallmark email or preferred username',254);
  if(!/^\d{1,12}$/.test(eid))fail('Enter a valid EID.');
  if(email.includes('@')?!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email):!/^[A-Za-z0-9][A-Za-z0-9._+-]{0,99}$/.test(email))fail('Enter a valid Hallmark email or preferred username.');
  const scope={station:text(body.station,'station',20).toUpperCase(),account:text(body.account,'account',50).toUpperCase()};
  if(!/^[A-Z0-9][A-Z0-9 ._-]{0,19}$/.test(scope.station)||!/^[A-Z0-9][A-Z0-9 &/_.+-]{0,49}$/.test(scope.account))fail('Enter a valid station and account.');
  const position=positions.normalize(body.position||'Agent');if(!['Regional Manager','General Manager','Business Manager','Duty Manager','Senior Supervisor','Supervisor','Lead','Agent'].includes(position))fail('Choose a valid requested title.',403);
  const remark=body.rmk??'';if(typeof remark!=='string'||remark.length>2000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(remark))fail('Enter a remark of up to 2,000 characters.');
  const rmk=remark.trim();return {name,eid,...scope,email,position,...(rmk?{rmk}:{})};
 };
 return {db,get,read,autoComplete,
  beginProvisioning:db.transaction(id=>{const r=get(id);if(r.status!=='pending'||r.automation)return false;r.automation={status:'processing',at:now().toISOString()};r.revision++;put(r);return true;}),
  finishProvisioning:db.transaction((id,outcome)=>{const r=get(id);if(r.automation?.status!=='processing')return;r.automation=outcome;if(outcome.status==='created'){r.completedAt=event(r,{id:'system',name:'System'},'complete','Account created automatically','Reporting manager: '+outcome.managerName+' ('+outcome.managerTitle+'). Account created and welcome email accepted. Awaiting administrator review.');r.status='completed';r.autoProvisioned=true;}else event(r,{id:'system',name:'System'},'processing','Manual Processing required',outcome.reason);r.revision++;put(r);}),
  reviewCreation:db.transaction((user,id,body)=>{const e=employee(user),r=get(id);if(!visible(r,user,e)||!administrator(user,e))fail('Only an administrator can review creation records.',403);if(r.automation?.status!=='created'||r.creationReview||r.revision!==body.revision)fail('Creation record changed. Refresh before reviewing.',409);event(r,e,'review-creation','Account creation reviewed','Account details, reporting manager and welcome email reviewed.');r.creationReview=r.history.at(-1);r.revision++;put(r);return view(r,user,e);}),
  canCheckAccount(user){const e=employee(user);if(!canCreate(e)&&!administrator(user,e))fail('Only request creators and administrators can check sign-in accounts.',403);},
  transferOptions(user,id){const e=employee(user),r=get(id);if(!(require('./personalAccess').recordAllowed(e,'request.newAccess',r)||require('./personalAccess').recordAllowed(e,'request.review',r)))fail('Request account access denied.',403);if(r.status!=='pending'||!reviewer(r,user,e))fail('Only the current reviewer can transfer this request.',403);return {revision:r.revision,people:employees.get().employees.filter(person=>person.name&&!person.accountDisabled&&person.id!==e.id&&person.id!==r.employee.id).map(person=>({id:person.id,name:person.name,position:person.position,station:accounts.isHeadquarter(person)?'HQ':person.station,account:accounts.isHeadquarter(person)?'HQ':person.account,...require('./requestPerson')(person,employees)}))};},
  list(user){autoComplete();const e=employee(user);return {employee:{id:e.id,name:e.name,...require('./requestPerson')(e,employees),position:e.position,...accounts.scope(e)},canCreate:canCreate(e),canManageRequests:Boolean(administrator(user,e)),requests:db.prepare('SELECT data FROM new_access_requests ORDER BY rowid DESC').all().map(row=>JSON.parse(row.data)).filter(r=>visible(r,user,e)).map(r=>view(r,user,e))};},
  create:db.transaction((user,body)=>{
   const e=employee(user);if(!canCreate(e))fail('Only the Main Account Business Manager can request new access.',403);
   if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.requestId||''))fail('Invalid request reference.');
   const fields=cleanFields(body.fields||{},e),existing=db.prepare('SELECT data FROM new_access_requests WHERE id=?').get(body.requestId);
   if(existing){const old=JSON.parse(existing.data);if(!require('./personalAccess').recordAllowed(e,'request.newAccess',old)||!accounts.same(e,old.employee))fail('Request account access denied.',403);if(old.status==='deleted')fail('This request was deleted. Start a new request.',409);if(old.employee.id!==e.id)fail('Only the requester can edit this request.',403);if(old.status==='draft'){if(body.revision!==old.revision)fail('Request changed. Reload before resubmitting.',409);old.fields=fields;old.title=fields.station+'/'+fields.account+' Request New Access';old.status='pending';delete old.automation;old.revision++;delete old.returnedTo;delete old.reviewDraft;delete old.profileReview;old.submittedAt=event(old,e,'submit','Resubmitted for approval');put(old);return view(old,user,e);}if(JSON.stringify({...old.fields,position:old.fields.position||'Agent'})!==JSON.stringify(fields))fail('Request reference already used.',409);return view(old,user,e);}
   const scope=accounts.scope(e),r={id:body.requestId,title:fields.station+'/'+fields.account+' Request New Access',employee:{id:e.id,name:e.name,eid:e.eid||'',...scope},fields,status:'pending',revision:1,approvals:[],history:[]};
   r.submittedAt=event(r,e,'submit','Submitted to System Admin for approval');put(r);return view(r,user,e);
  }),
  decide:db.transaction((user,id,body)=>{
   autoComplete();const e=employee(user),r=get(id);if(!(require('./personalAccess').recordAllowed(e,'request.newAccess',r)||require('./personalAccess').recordAllowed(e,'request.review',r)))fail('Request account access denied.',403);if(!reviewer(r,user,e))fail('Only the current reviewer can review this new access request.',403);
   if(r.automation?.status==='processing')fail('Account creation is in progress. Refresh shortly.',409);if(body.revision!==r.revision)fail('Request changed. Refresh before reviewing.',409);
   if(r.status!=='pending')fail('This request is no longer awaiting approval.',409);
   if(!['review-profile','approve','reject','return','transfer'].includes(body.action))fail('Choose a request action.');
   if(body.action==='review-profile'){
    if(r.profileReview)fail('Employee profile review is already recorded.',409);
    if(!/^\d{1,12}$/.test(r.fields?.eid||''))fail('Return this request for revision so the requester can enter an EID.',409);
    event(r,e,'review-profile','Employee profile reviewed','Employee name and EID checked against employee records. Requested sign-in ID reviewed.');
    r.profileReview=r.history.at(-1);
    r.revision++;
    put(r);
    return view(r,user,e);
   }
   if(body.action==='approve'&&!r.profileReview)fail('Review the employee profile before approving this request.',409);
   const note=String(body.note||'').trim()||(body.action==='approve'?'Approve':'');if(note.length>2000||['reject','return'].includes(body.action)&&!note)fail('Enter a reason for rejection or return (up to 2,000 characters).');
   if(body.action==='transfer'){
    const target=employees.get().employees.find(person=>person.id===body.employeeId&&person.name&&!person.accountDisabled);
    if(!target||target.id===e.id||target.id===r.employee.id)fail('Choose another active employee, excluding the requester.');
    event(r,e,'transfer','Transferred to '+target.name,note);Object.assign(r.history.at(-1),{targetId:target.id,targetName:target.name,position:e.position});
    r.reviewerId=target.id;r.reviewerName=target.name;r.reviewerPosition=target.position;delete r.reviewDraft;r.revision++;put(r);return view(r,user,e);
   }
   if(body.action==='return'){event(r,e,'return','Returned to requester for revision',note);r.status='draft';r.returnedTo=r.employee.id;r.approvals=[];delete r.approvedAt;delete r.profileReview;delete r.reviewDraft;r.revision++;put(r);return view(r,user,e);}
   const at=event(r,e,body.action,body.action==='approve'?'Approved':'Rejected',note);
   delete r.reviewDraft;delete r.autoCompleted;r.approvals.push({employeeId:e.id,name:e.name,position:e.position,action:body.action,note,at});r.status=body.action==='approve'?'approved':'rejected';if(r.status==='approved'){r.approvedAt=at;r.completedAt=event(r,{id:'system',name:'System'},'complete','Completed automatically after approval','No requester confirmation required.');r.autoCompleted=true;r.status='completed';}r.revision++;
   put(r);return view(r,user,e);
  }),
  recall:db.transaction((user,id,body)=>{
   autoComplete();const e=employee(user),r=get(id),approval=r.approvals?.at(-1);
   if(!reviewer(r,user,e)||approval?.employeeId!==e.id)fail('Only the person who submitted this review can recall it.',403);
   if(body.revision!==r.revision)fail('Request changed. Refresh before recalling.',409);
   if(!['approved','rejected'].includes(r.status)&&!(r.status==='completed'&&r.autoCompleted))fail('Only an unfinished review can be recalled.',409);
   r.reviewDraft={employeeId:e.id,note:approval.note||'',action:approval.action};
   event(r,e,'recall','Review recalled',approval.note||'');r.history.at(-1).previousReview={...approval};r.approvals.pop();r.status='pending';delete r.completedAt;delete r.autoCompleted;delete r.approvedAt;r.revision++;put(r);return view(r,user,e);
  }),
  lifecycle:db.transaction((user,id,body)=>{
   const e=employee(user),r=get(id);if(!(require('./personalAccess').recordAllowed(e,'request.newAccess',r)||require('./personalAccess').recordAllowed(e,'request.review',r)))fail('Request account access denied.',403);
   if(r.employee.id!==e.id&&!administrator(user,e))fail('Only the requester or an administrator can delete this request.',403);
   if(r.automation?.status==='processing')fail('Account creation is in progress. Refresh shortly.',409);if(body.action!=='delete')fail('Choose delete.');if(body.revision!==r.revision||r.status==='deleted')fail('Request changed. Refresh before deleting.',409);
   event(r,e,'delete','Request deleted');r.status='deleted';r.revision++;put(r);return {id:r.id,deleted:true};
  }),
  complete:db.transaction((user,id,body)=>{
   autoComplete();const e=employee(user),r=get(id);if(!(require('./personalAccess').recordAllowed(e,'request.newAccess',r)||require('./personalAccess').recordAllowed(e,'request.review',r)))fail('Request account access denied.',403);if(r.employee.id!==e.id)fail('Only the requester can complete this request.',403);
   if(body.revision!==r.revision)fail('Request changed. Refresh before completing.',409);
   if(r.status!=='approved')fail('A System Admin must approve this request before you can complete it.',409);
   r.completedAt=event(r,e,'complete','Completed by requester');r.status='completed';r.revision++;put(r);return view(r,user,e);
  })
 };
}
function registerNewAccess(app,{employees,profiles,authenticate,now,firebaseDirectory,accountWelcome}){
 const store=createNewAccessStore({employees,profiles,now,accountWelcome});
 const provision=require('./autoAccessProvisioning').createAutoAccessProvisioning({employees,store,accountWelcome,directory:firebaseDirectory||require('./firebaseDirectory').createFirebaseDirectory()});
 const existingAccounts=require('./newAccessExistingAccounts').createExistingAccountAssignments({employees,profiles});
 require('./approvalPush').attachPush(store,{db:employees.db,source:'new_access',read:(user,id)=>store.read(user,id),name:'New Access Request'});
 app.use('/new-access-api',require('express').json({limit:'16kb'}),async(req,res,next)=>{res.set('Cache-Control','private, no-store');try{req.newAccessUser=require('./workspaceScope').attachWorkspace(req,await authenticate(req));next();}catch{res.status(401).json({error:'Sign in required.'});}});
 const handle=fn=>async(req,res)=>{try{res.json(await fn(req));}catch(e){res.status(e.status||400).json({error:e.message});}};
 app.get('/new-access-api',handle(req=>store.list(req.newAccessUser)));
 app.post('/new-access-api/check-account',handle(async req=>{store.canCheckAccount(req.newAccessUser);const identifier=normalize(req.body?.identifier);if(!identifier||identifier.length>254||/[\s<>\x00-\x1f]/.test(identifier))fail('Enter a valid sign-in ID.');const local=(employees.getAll?.()||employees.get()).employees.some(row=>[normalize(row.loginId),normalize(row.username)].includes(identifier));let user=null;if(identifier.includes('@')){try{firebaseDirectory||=require('./firebaseDirectory').createFirebaseDirectory();user=await firebaseDirectory.getByEmail(identifier);}catch(error){if(!local)throw error;}}const match=existingAccounts.inspect(req.newAccessUser,identifier),creation=require('./accountCreationStatus').read(employees.db,user,req.body?.requestId);return {exists:local||Boolean(user),disabled:Boolean(user?.disabled),...creation,...match,...(user?.disabled?{canAddAccounts:false,accountChoices:[]}:{})};}));
 app.post('/new-access-api/existing-accounts',handle(req=>{store.canCheckAccount(req.newAccessUser);return existingAccounts.save(req.newAccessUser,req.body);}));
 app.post('/new-access-api',handle(async req=>{const record=store.create(req.newAccessUser,req.body);return provision(req.newAccessUser,record);}));
 app.post('/new-access-api/:id/review-creation',handle(req=>store.reviewCreation(req.newAccessUser,req.params.id,req.body)));
 app.get('/new-access-api/:id',handle(req=>store.read(req.newAccessUser,req.params.id)));
 app.get('/new-access-api/:id/transfer-options',handle(req=>store.transferOptions(req.newAccessUser,req.params.id)));
 app.post('/new-access-api/:id/decision',handle(req=>store.decide(req.newAccessUser,req.params.id,req.body)));
 app.post('/new-access-api/:id/recall',handle(req=>store.recall(req.newAccessUser,req.params.id,req.body)));
 app.post('/new-access-api/:id/lifecycle',handle(req=>store.lifecycle(req.newAccessUser,req.params.id,req.body)));
 app.post('/new-access-api/:id/complete',handle(req=>store.complete(req.newAccessUser,req.params.id,req.body)));
 const manualNotices=require('./newAccessManualNotice').createManualNotices({employees,now});
 const finishProvisioning=store.finishProvisioning;store.finishProvisioning=(...args)=>{const result=finishProvisioning(...args);try{manualNotices.tick();}catch(error){console.error('Manual creation notice pending:',error.message);}return result;};
 store.autoComplete();manualNotices.tick();const timer=setInterval(()=>{try{store.autoComplete();manualNotices.tick();}catch(error){console.error('New access auto-completion failed:',error.message);}},60000);timer.unref();
 return {store,close:()=>{clearInterval(timer);manualNotices.close();}};
}
module.exports={createNewAccessStore,registerNewAccess};

