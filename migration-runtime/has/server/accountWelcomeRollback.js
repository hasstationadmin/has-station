const normalize=v=>String(v||'').trim().toLowerCase();
function createWelcomeRollback({db,directory,deleteLoginCredentials=async()=>{},redactPayload=value=>value,onChange=()=>{}}){
 db.exec(`CREATE TABLE IF NOT EXISTS account_welcome_profile_before(operation_id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS account_welcome_rollback(operation_id TEXT PRIMARY KEY,status TEXT NOT NULL,error TEXT,updated_at TEXT NOT NULL);`);
 const exists=table=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
 function capture(operation,body){
  if(db.prepare('SELECT 1 FROM account_welcome_profile_before WHERE operation_id=?').get(operation.operation_id))return;
  const data=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data);
  const prior=body.employeeId?data.employees.find(p=>p.id===body.employeeId):null;
  db.prepare('INSERT INTO account_welcome_profile_before VALUES(?,?)').run(operation.operation_id,JSON.stringify({existing:!!body.employeeId,profile:prior||null}));
 }
 const state=id=>db.prepare('SELECT status,error FROM account_welcome_rollback WHERE operation_id=?').get(id)||null;
 async function rollback(id){
  if(state(id)?.status==='removed')return 'removed';
  const operation=db.prepare('SELECT * FROM employee_account_creation WHERE operation_id=?').get(id);
  if(!operation||!['complete','linked','awaiting_welcome','rollback_pending'].includes(operation.status))return 'unavailable';
  const stamp=(status,error=null)=>db.prepare('INSERT OR REPLACE INTO account_welcome_rollback VALUES(?,?,?,?)').run(id,status,error,new Date().toISOString());
  try{
   const intent=JSON.parse(operation.intent),beforeRow=db.prepare('SELECT data FROM account_welcome_profile_before WHERE operation_id=?').get(id),before=beforeRow?JSON.parse(beforeRow.data):{existing:!!intent.employeeId,profile:null};
   const linked=db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(operation.uid);
   const user=await directory.get(operation.uid);
   if(user&&(normalize(user.email)!==normalize(operation.email)||user.lastSignInTime||user.emailVerified||user.providers?.some(p=>p!=='password'))){stamp('protected','Account has been used or identity changed');return 'protected';}
   if(require('./employees').ADMIN_EMAILS.has(normalize(operation.email))){stamp('protected','Protected account');return 'protected';}
   if(linked&&linked.employee_id!==operation.employee_id)throw Error('Employee link changed');
   if(before.existing&&!before.profile){stamp('protected','Original employee snapshot unavailable');return 'protected';}
   const data=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data),target=data.employees.find(p=>p.id===operation.employee_id);
   if(target&&normalize(target.loginId)!==normalize(operation.email))throw Error('Employee login changed');
   if(operation.employee_id&&db.prepare('SELECT 1 FROM employee_accounts WHERE employee_id=? AND uid<>?').get(operation.employee_id,operation.uid))throw Error('Employee has another login');
   stamp('pending');
   if(user)await directory.setDisabled(operation.uid,true);
   db.prepare("UPDATE employee_account_creation SET status='rollback_pending' WHERE operation_id=?").run(id);
   await directory.remove(operation.uid);
   if(await directory.get(operation.uid))throw Error('Firebase removal unconfirmed');
   await deleteLoginCredentials(operation.uid,'welcome-delivery-rollback');
   db.transaction(()=>{
    const latest=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data);
    const employeeId=operation.employee_id;
    const mail=db.prepare('SELECT payload FROM account_welcome_mail WHERE operation_id=?').get(id);
    if(before.existing){latest.employees=latest.employees.map(p=>p.id===employeeId?{...p,loginId:before.profile.loginId||'',username:before.profile.username||''}:p);}
    else if(employeeId){
     latest.employees=latest.employees.filter(p=>p.id!==employeeId).map(p=>({...p,...(p.reportsTo===employeeId?{reportsTo:''}:{}),...(p.membershipReporting?{membershipReporting:p.membershipReporting.map(s=>({...s,...(s.reportsTo===employeeId?{reportsTo:''}:{})}))}:{})}));
     for(const table of ['employee_reporting','employee_membership_reporting'])if(exists(table))db.prepare('UPDATE '+table+' SET manager_id=? WHERE manager_id=?').run('',employeeId);
     for(const table of ['employee_reporting','employee_membership_reporting','employee_organization_nodes','employee_workspace_access','employee_avatars','employee_account_status_users','employee_permission_overrides','personal_access_settings','employee_login_email_pending'])if(exists(table))db.prepare('DELETE FROM '+table+' WHERE employee_id=?').run(employeeId);
    }
    latest.revision++;latest.updatedAt=new Date().toISOString();latest.updatedBy='welcome-delivery-rollback';db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(latest));
    for(const table of ['employee_accounts','employee_link_attempts','notification_tokens','approval_push_outbox','hr_notification_messages','pbb_guest_sessions'])if(exists(table))db.prepare('DELETE FROM '+table+' WHERE uid=?').run(operation.uid);
    db.prepare("UPDATE employee_account_creation SET status='welcome_failed',lease_until=0 WHERE operation_id=?").run(id);
    db.prepare("UPDATE account_welcome_mail SET status='failed',payload=?,lease_until=0,error='Welcome delivery failed; account removed' WHERE operation_id=?").run(redactPayload(mail.payload),id);
    stamp('removed');
   })();onChange();return 'removed';
  }catch(error){db.prepare('INSERT OR REPLACE INTO account_welcome_rollback VALUES(?,?,?,?)').run(id,'pending',String(error.message).slice(0,300),new Date().toISOString());return 'pending';}
 }
 return {capture,rollback,state};
}
module.exports={createWelcomeRollback};
