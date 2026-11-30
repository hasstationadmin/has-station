import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),normal=value=>String(value||'').trim().toLowerCase();
const fail=(message,status=409)=>{throw Object.assign(Error(message),{status});};
export function registerAdminAccountRecreation(app,{store,employees,passkeys,firebase,authenticate,readToken,flush,profiles}){
 const people=()=> (employees.getAll?.()||employees.get()).employees;
 function getStatus(id){
  const record=store.all().filter(record=>record.rebuild?.source==='login-support'&&record.rebuild.employeeId===id).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];
  return record?{requestId:record.id,state:record.rebuild.state,email:record.rebuild.email,error:record.rebuild.error||null,welcomeEmailSent:record.status==='completed'}:null;
 }
 const profile=id=>{
  const row=people().find(person=>person.id===id&&!person.mergedInto);
  if(!row)fail('Employee not found.',404);
  if(row.accountDisabled||row.accountStatusPending||require('../migration-runtime/has/server/employees').ADMIN_EMAILS.has(normal(row.loginId)))fail('This employee is disabled, pending or a protected administrator.',403);
  return row;
 };
 async function target(id,user){
  const row=profile(id),links=employees.db.prepare('SELECT uid,employee_id FROM employee_accounts').all(),linked=links.filter(link=>(employees.resolveId?.(link.employee_id)||link.employee_id)===id);
  if(linked.length!==1||links.some(link=>link.uid===linked[0]?.uid&&(employees.resolveId?.(link.employee_id)||link.employee_id)!==id))fail('Resolve the employee login links before recreating the account.');
  const remote=await firebase.getUser(linked[0].uid);
  if(remote.uid===user.uid||remote.disabled||normal(remote.email)!==normal(row.loginId)||require('../migration-runtime/has/server/employees').ADMIN_EMAILS.has(normal(remote.email))||!require('../migration-runtime/has/server/employeePasswordAccount').isEmployeePasswordAccount(remote,employees.db))fail('This login cannot be recreated from this screen.',403);
  const keys=passkeys.db.prepare('SELECT id,created FROM passkey_credentials WHERE uid=? ORDER BY id').all(remote.uid),security=passkeys.db.prepare('SELECT epoch,reset_after FROM passkey_accounts WHERE uid=?').get(remote.uid)||null;
  return {row,remote,version:crypto.createHash('sha256').update(JSON.stringify([row,remote.uid,remote.email,keys,security])).digest('hex')};
 }
 const handler=fn=>async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  try{const user=req.loginUser||await authenticate(req);store.checkAdmin(user);res.json(await fn(req,user));}
  catch(error){res.status(error.status||503).json({error:error.status?error.message:'Account recreation is temporarily unavailable. Refresh and retry the same operation.',code:error.code});}
 };
 const path='/employee-security-api/recreate/:id';
 app.get(path,handler(async(req,user)=>{
  profile(req.params.id);const operation=getStatus(req.params.id);
  if(operation&&operation.state!=='completed')return {employeeId:req.params.id,email:operation.email,operation};
  const selected=await target(req.params.id,user);return {employeeId:selected.row.id,email:selected.remote.email,version:selected.version,operation};
 }));
 app.post(path,handler(async(req,user)=>{
  passkeys.recentPasskey(user,readToken(req));profile(req.params.id);const body=req.body||{};
  if(typeof body.requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.requestId))fail('Refresh the employee and start a new recreation.',400);
  const existing=store.db.prepare('SELECT data FROM account_recovery_requests WHERE id=?').get(body.requestId);
  if(existing){
   const record=JSON.parse(existing.data);
   if(record.rebuild?.source!=='login-support'||record.rebuild.employeeId!==req.params.id||record.rebuild.actor.uid!==user.uid)fail('This operation belongs to another account. Refresh before recreating.');
   if(record.rebuild.state==='completed')return {...getStatus(req.params.id),requestId:record.id,state:'completed',welcomeEmailSent:true};
   if(record.rebuild.state==='failed'){
    const operation=employees.db.prepare('SELECT status FROM employee_account_creation WHERE operation_id=?').get(record.rebuild.operationId);
    if(operation?.status==='rollback_pending')fail('Account cleanup is still in progress. Refresh and retry after cleanup completes.');
    if(operation?.status==='welcome_failed')record.rebuild.operationId=crypto.randomUUID();
    record.rebuild.state='queued';record.status='approved';delete record.rebuild.error;record.revision++;record.updatedAt=new Date().toISOString();store.put(record);
   }
  }else{
   const {row,remote,version}=await target(req.params.id,user);
   if(body.version!==version||normal(body.confirmation)!==normal(remote.email))fail('The selected employee login changed. Refresh before recreating.');
   const active=store.all().find(record=>record.rebuild?.employeeId===row.id&&record.status==='approved'&&record.rebuild.state!=='completed');
   if(active)fail('Account recreation is already in progress. Refresh its status instead of starting another.');
   const record=store.create({requestId:body.requestId,issue:'passkey-rebuild',email:remote.email,fullName:row.name,station:row.station,account:row.account,eid:String(row.code||'Not recorded')});
   store.decide(user,record.id,{revision:record.revision,action:'approve',identityVerified:true,identityNote:'Authenticated security owner selected this employee and confirmed the existing linked login email.',note:'Security owner requested deletion and recreation of the login from the employee Login support panel.',recreateConfirmed:true},profiles?.linked(user),undefined,{employeeId:row.id,oldUid:remote.uid,email:normal(remote.email),operationId:crypto.randomUUID(),actor:{uid:user.uid,email:user.email},state:'queued',oldDeleted:false,allowUsed:true,source:'login-support'});
  }
  void flush().catch(()=>{});return getStatus(req.params.id);
 }));
 return {getStatus};
}
