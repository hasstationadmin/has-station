const model=require('../public/organization-model');
const {createAccountStatus}=require('./employeeAccountStatus');
const normalize=value=>String(value||'').trim().toLowerCase();
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
function createEmployeeDeletion({store,directory,rows,onChange=()=>{},deleteLoginCredentials=()=>{}}){
 const db=store.db,exists=name=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)),busy=new Set();
 db.exec('CREATE TABLE IF NOT EXISTS employee_deleted_profiles(employee_id TEXT PRIMARY KEY,data TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL); CREATE TABLE IF NOT EXISTS employee_deleted_account_users(uid TEXT PRIMARY KEY,employee_id TEXT NOT NULL,at TEXT NOT NULL)');
 const status=createAccountStatus({store,directory,onChange});
 async function remove(body,actor,access){
  const all=rows(),row=all.find(person=>person.id===body.id),current=store.get();
  if(!model.canDelete(row,{...access,isServerOwner:require('./serverOwners').isOwner(actor)},all))fail('Only Business Managers and above can delete lower-ranked employees whose Main account is within their management scope. Server owners cannot be deleted.',403);
  if(body.revision!==current.revision)fail('Employee data changed. Reload before deleting.',409);
  if(body.confirmation!==row.name)fail('Confirm the employee name before deleting.');
  if(busy.has(row.id))fail('This employee is already being deleted.',409);busy.add(row.id);
  try{
   const profileIds=new Set(current.employees.filter(person=>(store.resolveId?.(person.id)||person.id)===row.id).map(person=>person.id));profileIds.add(row.id);
   const profiles=current.employees.filter(person=>profileIds.has(person.id));
   const links=exists('employee_accounts')?db.prepare('SELECT uid,employee_id FROM employee_accounts').all().filter(link=>(store.resolveId?.(link.employee_id)||link.employee_id)===row.id):[];
   const emails=[...new Set(profiles.flatMap(person=>[person.loginId,person.username,person.email,person.companyEmail]).map(normalize).filter(Boolean))],remote=await directory.list(true),uids=[...new Set([...links.map(link=>link.uid),...remote.filter(user=>emails.includes(normalize(user.email))).map(user=>user.uid)])];
   for(const uid of uids){const user=remote.find(value=>value.uid===uid),otherLink=exists('employee_accounts')&&db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(uid);if(otherLink&&(store.resolveId?.(otherLink.employee_id)||otherLink.employee_id)!==row.id)fail('A matching Firebase login belongs to another employee. Resolve the account link before deleting.',409);if(user&&require('./employees').ADMIN_EMAILS.has(normalize(user.email)))fail('Protected administrator Firebase accounts cannot be deleted from an employee profile.',403);if(user&&!links.some(link=>link.uid===uid)&&all.some(person=>!profileIds.has(person.id)&&[person.loginId,person.username,person.email,person.companyEmail].some(email=>normalize(email)===normalize(user.email))))fail('A matching login email is shared with another employee profile. Resolve the duplicate before deleting.',409);}
   await status.change(current.employees.find(person=>person.id===row.id),true,actor);
   try{for(const uid of uids){await directory.remove(uid);if(directory.get&&await directory.get(uid))throw Error('Firebase account still exists');await deleteLoginCredentials(uid,actor);}}catch(error){throw Object.assign(Error('The employee remains blocked. Login account or credential cleanup failed; retry deleting this employee.'),{status:502});}
   db.transaction(()=>{
    const latest=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data),target=latest.employees.find(person=>person.id===row.id);if(!target)fail('Employee no longer exists.',409);
    const at=new Date().toISOString(),parent=all.some(person=>person.id===row.reportsTo&&person.id!==row.id)?row.reportsTo:'';
    db.prepare('INSERT OR REPLACE INTO employee_deleted_profiles VALUES(?,?,?,?)').run(row.id,JSON.stringify({deleted:true}),actor,at);
    for(const uid of uids)db.prepare('INSERT OR REPLACE INTO employee_deleted_account_users VALUES(?,?,?)').run(uid,row.id,at);
    latest.employees=latest.employees.filter(person=>!profileIds.has(person.id)).map(person=>({...person,...(profileIds.has(person.reportsTo)?{reportsTo:parent}:{}),...(person.membershipReporting?{membershipReporting:person.membershipReporting.map(scope=>({...scope,...(profileIds.has(scope.reportsTo)?{reportsTo:parent}:{})}))}:{})}));
    latest.revision++;latest.updatedAt=at;latest.updatedBy=actor;db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(latest));
    for(const id of profileIds){
     for(const table of ['employee_reporting','employee_membership_reporting'])if(exists(table))db.prepare('UPDATE '+table+' SET manager_id=? WHERE manager_id=?').run(parent,id);
     for(const table of ['employee_accounts','employee_reporting','employee_membership_reporting','employee_organization_nodes','employee_workspace_access','employee_avatars','employee_account_status_users','employee_permission_overrides','personal_access_settings','employee_login_email_pending'])if(exists(table))db.prepare('DELETE FROM '+table+' WHERE employee_id=?').run(id);
     // Keep alias IDs for historical references, but discard copied personal profiles.
     if(exists('employee_profile_merges'))db.prepare("UPDATE employee_profile_merges SET source_snapshot='{}' WHERE source_employee_id=? OR target_employee_id=?").run(id,id);
     if(exists('employee_deleted_profiles'))db.prepare("UPDATE employee_deleted_profiles SET data=? WHERE employee_id=?").run(JSON.stringify({deleted:true}),id);
    }
    for(const uid of uids){
     for(const table of ['employee_accounts','employee_link_attempts','notification_tokens','approval_push_outbox','hr_notification_messages','pbb_guest_sessions','account_welcome_mail'])if(exists(table))db.prepare('DELETE FROM '+table+' WHERE uid=?').run(uid);
     // Preserve operation IDs against replay without retaining the original provisioning payload.
     if(exists('employee_account_creation'))db.prepare("UPDATE employee_account_creation SET email='',intent='{}',status='deleted',lease_until=0,lease_token='' WHERE uid=?").run(uid);
    }
   })();try{onChange();}catch{}return {id:row.id,name:row.name};
  }finally{busy.delete(row.id);}
 }
 return {remove};
}
module.exports={createEmployeeDeletion};
