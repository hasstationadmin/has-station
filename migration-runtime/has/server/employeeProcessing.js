const crypto=require('node:crypto'),positions=require('../public/employee-positions'),groups=require('../public/employee-account-groups'),model=require('../public/organization-model');
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
function registerEmployeePending(app,{store,onChange=()=>{},welcome,directory=require('./firebaseDirectory').createFirebaseDirectory()}){
 const db=store.db,normalize=value=>String(value||'').trim().toLowerCase(),{ADMIN_EMAILS}=require('./employees'),{organizationRows}=require('./employeeOrganization');
 db.exec(`CREATE TABLE IF NOT EXISTS employee_accounts(uid TEXT PRIMARY KEY,employee_id TEXT NOT NULL,provider TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS employee_google_account ON employee_accounts(employee_id) WHERE provider='google.com';
 CREATE TABLE IF NOT EXISTS employee_pending_audit(id INTEGER PRIMARY KEY,uid TEXT NOT NULL,employee_id TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS employee_account_creation(operation_id TEXT PRIMARY KEY,uid TEXT NOT NULL UNIQUE,email TEXT NOT NULL,actor TEXT NOT NULL,intent TEXT NOT NULL,status TEXT NOT NULL,employee_id TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,lease_token TEXT NOT NULL DEFAULT '',lease_until INTEGER NOT NULL DEFAULT 0);`);
 const all=()=>((store.getAll||store.get).call(store).employees||[]);
 const requireOwner=req=>{if(req.employeeAccess?.mode!=='admin'||req.employeeAccess.canManagePending!==true||req.employeeAdmin?.previewEmployeeId)fail('Only the owner can process employee login accounts.',403);};
 const pending=row=>row.email&&!row.disabled&&!normalize(row.email).endsWith('@mu.com')&&!ADMIN_EMAILS.has(normalize(row.email))&&!db.prepare('SELECT 1 FROM employee_accounts WHERE uid=?').get(row.uid);
 const managerOptions=body=>{const rows=model.forWorkspace(organizationRows(store),groups.scope(body)),existing=rows.find(row=>row.id===body.employeeId),person={...(existing||{id:'processing-new-employee'}),station:body.station,account:body.account,position:body.position};return model.managersFor(person,{mode:'admin'},rows).filter(row=>(!row.unassigned||positions.normalize(row.position)==='General Manager'&&!row.account&&row.station===body.station)&&(row.name||'').trim());};
 const defaultManager=body=>{
  const all=organizationRows(store),existing=all.find(row=>row.id===body.employeeId);
  if(existing&&groups.same(existing,body)&&positions.normalize(existing.position)===positions.normalize(body.position))return existing.reportsTo||'';
  const title=positions.normalize(body.position);
  if(['Agent','Supervisor'].includes(title)){
   const options=managerOptions(body);
   // Agents go to the Supervisor team, Supervisors to the Duty Manager team of their account.
   const team=options.find(row=>row.id===model.reportingTeam(body));
   if(team)return team.id;
   const tiers=title==='Agent'?['Supervisor','Duty Manager','Business Manager']:['Duty Manager'];
   for(const tier of tiers){
    const matches=options.filter(row=>groups.same(row,body)&&!row.accountDisabled&&!row.unassigned&&!model.isGroup(row.id)&&positions.normalize(row.position)===tier);
    if(matches.length)return matches.length===1?matches[0].id:'';
   }
   return '';
  }
  const rows=model.forWorkspace(all,groups.scope(body)),person={...(existing||{}),id:existing?.id||'processing-new-employee',station:body.station,account:body.account,position:body.position,reportsTo:'',unassigned:false};
  const proposed=model.applyDefaultReporting([...rows.filter(row=>row.id!==person.id),person]).find(row=>row.id===person.id)?.reportsTo||'';
  const options=managerOptions(body);if(proposed&&options.some(row=>row.id===proposed))return proposed;
  if(['Agent','Lead'].includes(positions.normalize(body.position))){const team=options.find(row=>model.isGroup(row.id));if(team)return team.id;}
  const local=options.filter(row=>groups.same(row,body)&&!model.isGroup(row.id)&&model.rank(row.position)>=0&&model.rank(row.position)<model.rank(body.position));
  const closest=Math.max(-1,...local.map(row=>model.rank(row.position))),matches=local.filter(row=>model.rank(row.position)===closest);return matches.length===1?matches[0].id:'';
 };
 const handler=fn=>async(req,res)=>{try{requireOwner(req);res.json(await fn(req));}catch(error){const known={'auth/email-already-exists':['This email already has a Firebase account. Select its existing account in Processing.',409],'auth/uid-already-exists':['Account creation is already in progress. Retry the same form.',409],'auth/invalid-email':['Enter a valid email address.',400],'auth/invalid-password':['The password does not meet Firebase requirements.',400],'auth/password-does-not-meet-requirements':['The password does not meet Firebase requirements.',400]},mapped=known[error.code];res.status(mapped?.[1]||error.status||503).json({error:mapped?.[0]||(error.status?error.message:'The account service is unavailable. Retry the same form; do not create a duplicate account.')});}};
 function plan(body,user){
  const data=store.get();if(!Number.isSafeInteger(body.revision)||body.revision!==data.revision)fail('Employee data changed. Refresh before processing this account.',409);
  if(typeof body.station!=='string'||typeof body.account!=='string'||!body.station.trim()||!body.account.trim())fail('Choose a main account.');
  const scope=groups.scope(body);if(!data.accounts.some(value=>groups.same(value,scope))&&!(scope.station==='HQ'&&scope.account==='HQ'))fail('Choose an existing main account.');
  if(!positions.valid(body.position))fail('Choose a valid title.');
  const email=normalize(user.email);let employee;
  if(body.employeeId){employee=data.employees.find(row=>row.id===body.employeeId&&!row.mergedInto);if(!employee)fail('Employee not found.',404);if(employee.accountDisabled||employee.accountStatusPending||ADMIN_EMAILS.has(normalize(employee.loginId))||db.prepare('SELECT 1 FROM employee_accounts WHERE employee_id=? AND uid!=?').get(employee.id,user.uid))fail('This employee is disabled, protected or already linked to another login account.',409);if(employee.loginId&&normalize(employee.loginId)!==email)fail('This employee has a different login email. Update their existing account instead.',409);}
  else employee={id:crypto.randomUUID(),email,loginId:'',username:'',nickname:'',attach:false,detach:false,spotter:false,additionalAccounts:[]};
  if(all().some(row=>row.id!==employee.id&&[row.loginId,row.username,row.email,row.companyEmail].some(value=>normalize(value)===email)))fail('An employee already uses this email. Select the existing employee profile instead of creating a duplicate.',409);
  const name=String(body.name||'').trim();if(!name||name.length>100)fail('Enter the employee full name.');
  const reportsTo=Object.hasOwn(body,'reportsTo')?String(body.reportsTo||''):defaultManager({...body,employeeId:employee.id});
  if(reportsTo&&!managerOptions({...body,employeeId:employee.id}).some(row=>row.id===reportsTo))fail('Choose a valid reporting manager for this title and account.');
  const updated={...employee,...scope,name,position:body.position,loginId:email,username:email};if(updated.additionalAccounts?.some(value=>groups.same(value,scope)))updated.additionalAccounts=updated.additionalAccounts.filter(value=>!groups.same(value,scope));
  // Check the line in this account's view, so people who belong here as an additional account count as team members (as in the reporting choices).
  const reporting=model.forWorkspace(organizationRows(store).filter(row=>row.id!==employee.id),scope).concat({...updated,reportsTo});
  try{model.validateLine(updated,reportsTo,reporting);for(const child of reporting.filter(row=>model.reportingManagers(row,reporting).some(manager=>manager.id===updated.id)))model.validateLine(child,child.reportsTo,reporting);}catch(error){fail(error.message);}
  return {revision:data.revision,employee:updated,reportsTo,rows:data.employees.some(row=>row.id===employee.id)?data.employees.map(row=>row.id===employee.id?updated:row):[...data.employees,updated]};
 }
 function savePlan(value,actor){try{store.save({revision:value.revision,employees:value.rows},actor);}catch(error){error.status=error.status||400;throw error;}}
 const assign=db.transaction((body,user,actor,operation)=>{
  const existing=db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(user.uid);if(existing){if(operation&&db.prepare('SELECT status FROM employee_account_creation WHERE operation_id=?').get(operation)?.status==='linked')return existing.employee_id;fail('This account was already assigned.',409);}
  const value=plan(body,user);savePlan(value,actor);
  db.prepare('INSERT INTO employee_reporting(employee_id,manager_id) VALUES(?,?) ON CONFLICT(employee_id) DO UPDATE SET manager_id=excluded.manager_id').run(value.employee.id,value.reportsTo);
  db.prepare('INSERT INTO employee_organization_nodes(employee_id,unassigned) VALUES(?,?) ON CONFLICT(employee_id) DO UPDATE SET unassigned=excluded.unassigned').run(value.employee.id,value.reportsTo?0:1);
  const at=new Date().toISOString();db.prepare('INSERT INTO employee_accounts VALUES(?,?,?,?)').run(user.uid,value.employee.id,user.providers?.includes('google.com')?'google.com':'password',at);
  db.prepare('INSERT INTO employee_pending_audit(uid,employee_id,actor,at) VALUES(?,?,?,?)').run(user.uid,value.employee.id,actor.uid||actor.email,at);
  if(operation)db.prepare("UPDATE employee_account_creation SET status='linked',employee_id=?,updated_at=? WHERE operation_id=?").run(value.employee.id,at,operation);
  return value.employee.id;
 });
 app.get('/employee-admin-api/pending/managers',handler(async req=>({defaultReportsTo:defaultManager(req.query),managers:managerOptions(req.query).map(({id,name,position,station,account,additionalAccounts=[]})=>({id,name,position,station,account,additionalAccounts:additionalAccounts.map(({station,account})=>({station,account}))}))})));
 app.get('/employee-admin-api/pending/records',handler(async()=>({records:db.prepare('SELECT operation_id,email,actor,intent,status,employee_id,created_at,updated_at FROM employee_account_creation ORDER BY created_at DESC LIMIT 200').all().map(row=>{const intent=JSON.parse(row.intent),managers=managerOptions(intent),manager=managers.find(m=>m.id===intent.reportsTo);return {id:row.operation_id,email:row.email,name:intent.name,station:intent.station,account:intent.account,position:intent.position,reportsTo:intent.reportsTo,managerName:manager?.name||intent.reportsTo||'Not assigned',actor:row.actor,status:row.status,createdAt:row.created_at,updatedAt:row.updated_at,employeeId:row.employee_id,requestId:intent.requestId||'',welcomeEmail:welcome?.status(row.operation_id)};})})));
 app.get('/employee-admin-api/pending',handler(async req=>{const data=store.get(),reporting=organizationRows(store),users=await directory.list(req.query.refresh==='1');return {revision:data.revision,accounts:[...(data.accounts||[]),...((data.accounts||[]).some(scope=>scope.station==='HQ'&&scope.account==='HQ')?[]:[{station:'HQ',account:'HQ'}])],positions:positions.selectablePositions,employees:data.employees.filter(row=>!row.mergedInto).map(({id,name,station,account,position,email,loginId,username,companyEmail})=>({id,name,station,account,position,email,loginId,username,companyEmail,reportsTo:reporting.find(row=>row.id===id)?.reportsTo||''})),pending:users.filter(pending).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).map(user=>{const matches=all().filter(employee=>[employee.email,employee.loginId,employee.username,employee.companyEmail].some(value=>normalize(value)===normalize(user.email)));return {...user,suggestedEmployeeId:matches.length===1?(matches[0].mergedInto||matches[0].id):null};})};}));
 app.post('/employee-admin-api/pending/assign',handler(async req=>{const body=req.body||{};if(typeof body.uid!=='string'||!body.uid||body.uid.length>128)fail('Choose an existing Firebase account.');const user=await directory.get(body.uid);if(!user||!pending(user))fail('This account is no longer waiting for assignment. Refresh Processing.',409);const employeeId=assign(body,user,req.employeeAdmin);onChange();return {assigned:true,employeeId};}));
 const createAccount=async req=>{
  const {password:discardedPassword,...body}=req.body||{},email=normalize(body.email),actor=String(req.employeeAdmin.uid||req.employeeAdmin.email);
  if(typeof body.email!=='string'||email.length>254||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))fail('Enter a valid login email address.');
  if(ADMIN_EMAILS.has(email)||email.endsWith('@mu.com'))fail('This sign-in address is reserved. Use the employee’s email address.');
  if(typeof body.operationId!=='string'||! /^[a-f0-9-]{36}$/i.test(body.operationId))fail('Start a new account creation form.');
  const intent=JSON.stringify({email,employeeId:body.employeeId||'',name:String(body.name||'').trim(),station:body.station,account:body.account,position:body.position,reportsTo:body.reportsTo||'',...(body.requestId?{requestId:body.requestId}:{})});
  let operation=db.prepare('SELECT * FROM employee_account_creation WHERE operation_id=?').get(body.operationId);
  if(operation&&(operation.actor!==actor||operation.intent!==intent))fail('This creation form was already used with different employee details. Start a new form.',409);
  if(['welcome_failed','rollback_pending'].includes(operation?.status))fail('Welcome email failed. The new login has been removed or is being removed. Correct the email and start a new creation form.',409);
  if(operation?.status==='complete'){const linked=db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(operation.uid),remote=await directory.get(operation.uid);if(linked?.employee_id!==operation.employee_id||!remote||remote.disabled)fail('This previously created account has since been removed or disabled. Refresh Processing.',409);welcome?.activate(body.operationId);await welcome?.flush();return {created:true,assigned:true,employeeId:operation.employee_id,email,welcomeEmail:welcome?.status(body.operationId)};}
  if(!operation){
   const candidate={uid:crypto.randomUUID(),email,providers:['password']},value=plan(body,candidate),rollback={};
   try{db.transaction(()=>{savePlan(value,req.employeeAdmin);throw rollback;})();}catch(error){if(error!==rollback)throw error;}
   if(await directory.getByEmail(email))fail('This email already has a Firebase account. Select its existing account in Processing.',409);
   const at=new Date().toISOString();db.prepare("INSERT OR IGNORE INTO employee_account_creation(operation_id,uid,email,actor,intent,status,created_at,updated_at) VALUES(?,?,?,?,?,'prepared',?,?)").run(body.operationId,candidate.uid,email,actor,intent,at,at);
   operation=db.prepare('SELECT * FROM employee_account_creation WHERE operation_id=?').get(body.operationId);
  }
  if(operation.actor!==actor||operation.intent!==intent)fail('This creation form was already used for another employee.',409);
  const lease=crypto.randomUUID();if(!db.prepare('UPDATE employee_account_creation SET lease_token=?,lease_until=? WHERE operation_id=? AND lease_until<?').run(lease,Date.now()+120000,body.operationId,Date.now()).changes)fail('This account is being processed. Wait a moment, then retry the same form.',409);
  const heartbeat=setInterval(()=>db.prepare('UPDATE employee_account_creation SET lease_until=? WHERE operation_id=? AND lease_token=?').run(Date.now()+120000,body.operationId,lease),20000);heartbeat.unref?.();
  try{
   let user=await directory.get(operation.uid);welcome?.prepare(operation,body,{reusePassword:Boolean(user)});if(['linked','awaiting_welcome'].includes(operation.status)&&(!user||db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(operation.uid)?.employee_id!==operation.employee_id))fail('The linked employee or login account has since been removed. Refresh Processing.',409);if(user&&normalize(user.email)!==email)fail('The reserved login account changed. Contact the system owner.',409);
   if(!user){if(await directory.getByEmail(email))fail('This email already has a Firebase account. Select its existing account in Processing.',409);try{user=await directory.create({uid:operation.uid,email,displayName:String(body.name).trim(),disabled:true});}catch(error){user=await directory.get(operation.uid);if(!user)throw error;}}
   if(normalize(user.email)!==email||user.uid!==operation.uid)fail('The reserved login account changed. Contact the system owner.',409);
   const latest=db.prepare('SELECT * FROM employee_account_creation WHERE operation_id=?').get(body.operationId);
   if(!['linked','awaiting_welcome'].includes(latest.status)){try{assign(body,user,req.employeeAdmin,body.operationId);}catch(error){try{if(!db.prepare('SELECT 1 FROM employee_accounts WHERE uid=?').get(operation.uid))await directory.remove(operation.uid);}catch{fail('The new login is held disabled because employee assignment failed. Retry this same form to finish processing.',503);}throw error;}}
   if(!welcome)fail('Welcome email service is required before activating a new account.',503);
   db.prepare("UPDATE employee_account_creation SET status='awaiting_welcome',updated_at=? WHERE operation_id=?").run(new Date().toISOString(),body.operationId);
   welcome.activate(body.operationId);await welcome.flush();onChange();
   const result=db.prepare('SELECT employee_id,status FROM employee_account_creation WHERE operation_id=?').get(body.operationId);
   if(result.status==='welcome_failed')fail('Welcome email could not be sent. The new HAS-Station and Firebase account was removed. Confirm the email and start a new creation form.',502);
   if(result.status!=='complete')fail('Welcome email and account activation are not complete. The login remains disabled. Retry this same form.',503);
   return {created:true,assigned:true,employeeId:result.employee_id,email,welcomeEmail:welcome.status(body.operationId)};
  }finally{clearInterval(heartbeat);db.prepare("UPDATE employee_account_creation SET lease_token='',lease_until=0 WHERE operation_id=? AND lease_token=?").run(body.operationId,lease);}
 };
 app.post('/employee-admin-api/pending/create',handler(createAccount));
 return {createAccount,defaultManager,managerOptions};
}
function createEmployeeProcessor(options){return registerEmployeePending({get(){},post(){}},options);}
module.exports={registerEmployeePending,createEmployeeProcessor};
