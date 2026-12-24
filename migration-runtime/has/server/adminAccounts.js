const owners=require('./serverOwners'),pbbLicense=require('../public/pbb-terminal-license'),groups=require('../public/employee-account-groups');
const normal=v=>String(v||'').trim().toLowerCase();
const iso=value=>value?new Date(value).toISOString():null;
function createAdminAccountDirectory({employees,passkeys,pbbDb=null,directory=require('./firebaseDirectory').createFirebaseDirectory(),now=()=>Date.now()}){
 // PBB history lives in the PBB database (pbb.db), not the employee database (EP.DB).
 const db=employees.db,security=passkeys.db,pbbHistoryDb=pbbDb||db;
 const table=name=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
 const rows=name=>table(name)?db.prepare('SELECT * FROM '+name).all():[];
 db.exec('CREATE TABLE IF NOT EXISTS admin_directory_snapshot(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL,synced_at INTEGER)');
 const stored=db.prepare('SELECT data,synced_at FROM admin_directory_snapshot WHERE id=1').get();
 let snapshot=stored?JSON.parse(stored.data):null,until=stored?.synced_at?stored.synced_at+60000:0,inflight=null,revision=0;
 const changes=new Map();
 const safe=u=>({uid:u.uid,email:u.email||'',displayName:u.displayName||'',createdAt:u.createdAt||null,disabled:!!u.disabled,lastSignInTime:u.lastSignInTime||null,emailVerified:!!u.emailVerified,providers:u.providers||[],passwordSet:u.passwordSet??snapshot?.find(row=>row.uid===u.uid)?.passwordSet??false,passwordSetupComplete:u.passwordSetupComplete??snapshot?.find(row=>row.uid===u.uid)?.passwordSetupComplete??null});
 function persist(at){db.prepare('INSERT INTO admin_directory_snapshot(id,data,synced_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,synced_at=excluded.synced_at').run(JSON.stringify(snapshot),at||null);}
 function remember(uid,user){
  const saved=user?safe(user):null;changes.set(uid,{user:saved,revision:++revision});
  if(!snapshot)return;
  snapshot=snapshot.filter(u=>u.uid!==uid);if(saved)snapshot.push(saved);persist(until?until-60000:null);
 }
 async function sync(){
  if(inflight)return inflight;
  const start=revision;
  inflight=Promise.resolve().then(async()=>{const [value,states]=await Promise.all([directory.list(),directory.passwordStateDetails?directory.passwordStateDetails():directory.passwordStates?.()]);return value.map(user=>{const state=states?.get(user.uid);return {...user,passwordSet:typeof state==='object'?state.passwordSet:states?state===true:user.passwordSet===true,...(typeof state==='object'?{passwordSetupComplete:state.passwordSetupComplete}:{})};});}).then(value=>{
   const merged=new Map(value.map(u=>[u.uid,safe(u)]));
   for(const [uid,change] of changes)if(change.revision>start){if(change.user)merged.set(uid,change.user);else merged.delete(uid);}
   snapshot=[...merged.values()];until=now()+60000;persist(now());
   for(const [uid,change] of changes)if(change.revision<=start)changes.delete(uid);
   return snapshot;
  }).finally(()=>inflight=null);
  return inflight;
 }
 const unsubscribe=require('./firebaseDirectory').subscribeDirectoryChanges?.(({uid,user})=>remember(uid,user))||(()=>{});
 async function users(refresh=false){
  if(refresh||!snapshot||snapshot.some(user=>typeof user.passwordSet!=='boolean'||directory.passwordStateDetails&&typeof user.passwordSetupComplete!=='boolean'))return sync();
  if(until<=now()&&!inflight)void sync().catch(error=>console.error('Admin directory sync failed:',error.message));
  return snapshot;
 }
 function requester(request,people,byId){const submitted=request?.history?.find(event=>event.action==='submit'),id=request?.employee?.id||submitted?.employeeId,resolved=employees.resolveId?.(id)||id,current=byId?byId.get(resolved):people.find(person=>person.id===resolved);return String(request?.employee?.name||submitted?.name||current?.name||'').trim()||null;}
 function context(includeAvatars=true){const avatars=new Map((includeAvatars?rows('employee_avatars'):[]).map(row=>[row.employee_id,row.data]));const people=(employees.getAll?.()||employees.get()).employees.filter(e=>!e.mergedInto),links=rows('employee_accounts'),requests=rows('new_access_requests').map(row=>JSON.parse(row.data)),welcomes=rows('account_welcome_mail');
  // Lookup maps keep the first match, exactly like the Array.find calls they replace.
  const first=(list,key)=>{const map=new Map();for(const item of list){const k=key(item);if(!map.has(k))map.set(k,item);}return map;};
  const peopleById=first(people,person=>person.id),requestsById=first(requests,r=>r.id),welcomeByOperation=first(welcomes,w=>w.operation_id);
  const operations=rows('employee_account_creation').map(row=>{const intent=JSON.parse(row.intent),request=requestsById.get(intent.requestId),welcome=welcomeByOperation.get(row.operation_id);return {id:row.operation_id,uid:row.uid,employeeId:row.employee_id||intent.employeeId||null,name:intent.name,email:row.email,station:intent.station,account:intent.account,position:intent.position,reportsTo:intent.reportsTo,actor:row.actor,requestId:intent.requestId||null,requestedBy:requester(request,people,peopleById),requestedAt:request?.submittedAt||request?.history?.find(e=>e.action==='submit')?.at||null,createdAt:row.created_at,updatedAt:row.updated_at,status:row.status,welcomeStatus:welcome?.status||'Not sent',welcomeSentAt:welcome?.sent_at||null};});
  const keys=new Map(security.prepare('SELECT uid,COUNT(*) count,MIN(created) created,MAX(last_used) lastUsed FROM passkey_credentials GROUP BY uid').all().map(row=>[row.uid,row]));
  const logins=new Map(security.prepare("SELECT uid,MAX(at) at FROM passkey_audit WHERE action IN ('passkey_registered','passkey_login','passkey_verified','totp_verified','recovery_code_used','recovery_completed') GROUP BY uid").all().map(row=>[row.uid,row.at]));
  // PBB checklist participation (Driver or Spotter part), keyed by the current employee id after merges.
  const pbb=new Map();if(pbbHistoryDb.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='employee_pbb_history'").get())for(const row of pbbHistoryDb.prepare('SELECT employee_id id,COUNT(*) count,MAX(at) last FROM employee_pbb_history GROUP BY employee_id').all()){const id=employees.resolveId?.(row.id)||row.id,current=pbb.get(id);pbb.set(id,{count:(current?.count||0)+row.count,last:current?.last&&current.last>row.last?current.last:row.last});}
  const group=(list,key)=>{const map=new Map();for(const item of list){const k=key(item);if(!map.has(k))map.set(k,[]);map.get(k).push(item);}return map;};
  // Employees by any of their login/contact emails (each person once per email, in list order).
  const peopleByEmail=new Map();for(const person of people)for(const email of new Set([person.loginId,person.email,person.companyEmail,person.username].map(normal).filter(Boolean))){if(!peopleByEmail.has(email))peopleByEmail.set(email,[]);peopleByEmail.get(email).push(person);}
  // Newest request first per email; a stable sort over list order, as before.
  const requestsByEmail=group(requests,r=>normal(r.fields?.email));for(const list of requestsByEmail.values())list.sort((a,b)=>String(b.submittedAt||'').localeCompare(String(a.submittedAt||'')));
  return {people,links,requests,operations,keys,logins,avatars,pbb,peopleById,requestsById,peopleByEmail,requestsByEmail,linkByUid:first(links,l=>l.uid),operationsByUid:group(operations,o=>o.uid)};
 }
 function entry(user,c){const link=c.linkByUid.get(user.uid),id=link&&(employees.resolveId?.(link.employee_id)||link.employee_id),matches=(normal(user.email)&&c.peopleByEmail.get(normal(user.email)))||[],person=id?c.peopleById.get(id)||null:matches.length===1?matches[0]:null,records=c.operationsByUid.get(user.uid)||[],latest=records.at(-1),key=c.keys.get(user.uid),lastHasLogin=c.logins.get(user.uid)||key?.lastUsed;
  const request=c.requestsById.get(latest?.requestId)||(c.requestsByEmail.get(normal(user.email))||[])[0];
  return {uid:user.uid,employeeId:person?.id||null,avatar:c.avatars.get(person?.id)||'',name:person?.name||user.displayName||latest?.name||user.email,email:user.email,station:person?.station||latest?.station||'Unassigned',account:person?.account||latest?.account||'',position:person?.position||latest?.position||'',additionalAccounts:person?.additionalAccounts||[],workspaceStations:person?.workspaceStations||[],stationOnly:!!person?.stationOnly,disabled:!!user.disabled||!!person?.accountDisabled,emailVerified:user.emailVerified===true,passwordSet:user.passwordSet===true&&(!records.length||user.passwordSetupComplete!==false),passkeyCount:key?.count||0,passkeyCreatedAt:iso(key?.created),lastHasLogin:iso(lastHasLogin),lastFirebaseSignIn:user.lastSignInTime||null,hasLoggedIn:!!(lastHasLogin||user.lastSignInTime),pbbChecklistCount:person?c.pbb.get(person.id)?.count||0:0,lastPbbChecklistAt:person?c.pbb.get(person.id)?.last||null:null,pbbLicenses:person?pbbLicense.all(person).filter(c=>c.id||c.expiry).map(({terminal,id,expiry})=>({terminal,id,expiry})):[],createdAt:user.createdAt||latest?.createdAt||null,requestedAt:request?.submittedAt||latest?.requestedAt||null,requestedBy:requester(request,c.people,c.peopleById),requestId:request?.id||latest?.requestId||null,records,missingAccount:!!user.missingAccount,linkConflict:!!id&&!person||!id&&matches.length>1};
 }
 return {async avatar(uid){
  const remote=(await users()).find(u=>u.uid===uid);if(!remote)throw Object.assign(Error('Account not found.'),{status:404});
  const link=rows('employee_accounts').find(row=>row.uid===uid),id=link&&(employees.resolveId?.(link.employee_id)||link.employee_id);
  const people=(employees.getAll?.()||employees.get()).employees.filter(e=>!e.mergedInto),matches=people.filter(e=>[e.loginId,e.email,e.companyEmail,e.username].some(v=>normal(v)&&normal(v)===normal(remote.email)));
  const person=id?people.find(e=>e.id===id):matches.length===1?matches[0]:null;
  return person&&table('employee_avatars')?db.prepare('SELECT data FROM employee_avatars WHERE employee_id=?').get(person.id)?.data||'':'';
 },sync,close(){unsubscribe();},async list(refresh=false,{includeAvatars=true}={}){const remote=await users(refresh),c=context(includeAvatars),accounts=remote.map(u=>entry(u,c));return {accounts,updatedAt:iso(now())};},async detail(uid){const c=context(),remote=await directory.get(uid);if(remote&&directory.passwordStateDetails){Object.assign(remote,(await directory.passwordStateDetails([uid])).get(uid));}else if(remote&&directory.passwordStates)remote.passwordSet=(await directory.passwordStates([uid])).get(uid)===true;remember(uid,remote);if(!remote){const op=c.operations.find(o=>o.uid===uid);if(!op)throw Object.assign(Error('Account not found.'),{status:404});return entry({uid,email:op.email,displayName:op.name,createdAt:op.createdAt,disabled:true,missingAccount:true},c);}return entry(remote,c);}};
}
function registerAdminAccounts(app,options){
 const service=createAdminAccountDirectory(options);
 const warm=()=>service.sync().catch(error=>console.error('Admin directory sync failed:',error.message));
 void warm();const syncTimer=setInterval(warm,60000);syncTimer.unref();
 const close=service.close;service.close=()=>{clearInterval(syncTimer);close();};
 const policy=require('./accountAccess');
 function personEntry(row,access,includeAvatar=true){if(access.pbbOnly)row=require('./stationPbbAccess').project(access.me,row);const memberships=[row,...(row.additionalAccounts||[])].filter(access.canScope);return {uid:'employee:'+row.id,employeeId:row.id,name:row.name,email:row.email||row.companyEmail||'',station:row.station,account:row.account,position:row.position,avatar:includeAvatar&&options.employees.db.prepare("SELECT name FROM sqlite_master WHERE name='employee_avatars'").get()?options.employees.db.prepare('SELECT data FROM employee_avatars WHERE employee_id=?').get(row.id)?.data||'':'',additionalAccounts:row.additionalAccounts||[],visibleMemberships:memberships.map(({station,account})=>({station,account})),accountSlots:[row,...(row.additionalAccounts||[])].map(({station,account})=>({station,account})),showAudit:false};}
 function people(access){return (options.employees.getAll?.()||options.employees.get()).employees.filter(row=>!row.mergedInto&&!row.createdForOrganization&&row.name&&access.canView(row));}
 // Employee profiles that no login account belongs to. Managers see every profile, so the owner's People & Access list shows these too.
 // They stay out of `accounts`, which the login statistics and the Excel export count.
 function withoutLogin(accounts,access,includeAvatar){const linked=new Set(accounts.map(row=>row.employeeId).filter(Boolean));return people(access).filter(row=>!linked.has(row.id)).map(row=>noLoginEntry(row,access,includeAvatar));}
 function noLoginEntry(row,access,includeAvatar=true){return {...personEntry(row,access,includeAvatar),noLoginAccount:true,showAudit:true};}
 function profile(access,uid){const id=uid.startsWith('employee:')?uid.slice(9):null,row=id&&people(access).find(row=>row.id===id);if(!row)throw Object.assign(Error('Employee not found in your account.'),{status:404});return row;}
 app.use('/admin-accounts-api',async(req,res,next)=>{res.set('Cache-Control','private, no-store');try{const user=req.loginUser||await options.authenticate(req),access=policy.accountAccess(options,user);if(!access.owner&&!access.scopes.length)return res.status(403).json({error:'Account View permission is required in your assigned account.'});req.accountAccess=access;next();}catch{return res.status(401).json({error:'Sign in required.'});}});
 const handle=fn=>async(req,res)=>{try{res.json(await fn(req));}catch(error){res.status(error.status||503).json({error:error.status?error.message:'Account information is temporarily unavailable. Refresh to retry.'});}};
 app.get('/admin-accounts-api/access',handle(req=>({access:{canViewAccount:true,isServerOwner:req.accountAccess.owner===true,...(req.accountAccess.pbbOnly?{pbbOnly:true}:{})}})));
 app.get('/admin-accounts-api/:uid/avatar',handle(async req=>{
  if(req.accountAccess.owner&&!req.params.uid.startsWith('employee:'))return {avatar:await service.avatar(req.params.uid)};
  return {avatar:personEntry(profile(req.accountAccess,req.params.uid),req.accountAccess).avatar};
 }));
 app.get('/admin-accounts-api',handle(async req=>{const access=req.accountAccess;if(access.owner){const result=await service.list(req.query.refresh==='1',{includeAvatars:req.query.summary!=='1'});return {...result,showAudit:true,accounts:result.accounts.map(row=>({...row,showAudit:true})),withoutLogin:withoutLogin(result.accounts,access,req.query.summary!=='1')};}return {accounts:people(access).map(row=>personEntry(row,access,req.query.summary!=='1')),pbbOnly:access.pbbOnly===true,showAudit:false,updatedAt:new Date().toISOString()};}));
 app.get('/admin-accounts-api/lookup',handle(async req=>{
  if(!req.accountAccess.owner)throw Object.assign(Error('Only the system owner can view login account status.'),{status:403});
  const employeeId=typeof req.query.employeeId==='string'?req.query.employeeId:'',email=typeof req.query.email==='string'?normal(req.query.email):'';
  if(!employeeId&&!email)throw Object.assign(Error('Select an employee or provide a login email.'),{status:400});
  const result=await service.list(false,{includeAvatars:false}),matches=result.accounts.filter(row=>employeeId?row.employeeId===employeeId:normal(row.email)===email);
  if(matches.length>1)throw Object.assign(Error('Multiple login accounts match. Review the employee in Admin.'),{status:409});
  return {account:matches[0]||null,matchedBy:employeeId?'employee':'email'};
 }));
 app.post('/admin-accounts-api/export',async(req,res)=>{try{
  if(!req.accountAccess.owner)return res.status(403).json({error:'Only the system owner can export Admin login accounts.'});
  const uids=req.body?.uids;if(!Array.isArray(uids)||!uids.length||uids.length>10000||uids.some(uid=>typeof uid!=='string')||new Set(uids).size!==uids.length)return res.status(400).json({error:'Choose the current login accounts to export.'});
  const result=await service.list(false,{includeAvatars:false}),byId=new Map(result.accounts.map(row=>[row.uid,row]));if(uids.some(uid=>!byId.has(uid)))return res.status(409).json({error:'Login accounts changed. Refresh the list before downloading.'});
  const station=req.body?.station??'',account=req.body?.account??'';
  if(typeof station!=='string'||typeof account!=='string'||station.length>80||account.length>80)return res.status(400).json({error:'Choose a valid station and account.'});
  const selected=uids.map(uid=>byId.get(uid));
  if(selected.some(row=>![row,...(row.additionalAccounts||[])].some(scope=>(!station||scope.station===station)&&(!account||scope.account===account))))return res.status(409).json({error:'Account assignments changed. Refresh the list before downloading.'});
  const buffer=await require('./adminAccountExport').workbook(selected,{station,account});
  res.set('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.set('Content-Disposition','attachment; filename="HAS-Admin-'+new Date().toISOString().slice(0,10)+'.xlsx"');res.send(Buffer.from(buffer));
 }catch{res.status(503).json({error:'Excel download is temporarily unavailable. Refresh to retry.'});}});
 app.get('/admin-accounts-api/:uid',handle(async req=>{const access=req.accountAccess;const uid=req.params.uid;if(access.owner)return uid.startsWith('employee:')?noLoginEntry(profile(access,uid),access):{...await service.detail(uid),showAudit:true};return personEntry(profile(access,uid),access);}));return service;
}
module.exports={createAdminAccountDirectory,registerAdminAccounts};
