const model=require('../public/organization-model');
const {createAccountStatus}=require('./employeeAccountStatus');
const normalize=value=>String(value||'').trim().toLowerCase();
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
function createEmployeeDeletion({store,directory,rows,onChange=()=>{}}){
 const db=store.db,exists=name=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)),busy=new Set();
 db.exec('CREATE TABLE IF NOT EXISTS employee_deleted_profiles(employee_id TEXT PRIMARY KEY,data TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL); CREATE TABLE IF NOT EXISTS employee_deleted_account_users(uid TEXT PRIMARY KEY,employee_id TEXT NOT NULL,at TEXT NOT NULL)');
 const status=createAccountStatus({store,directory,onChange});
 async function remove(body,actor,access){
  const all=rows(),row=all.find(person=>person.id===body.id),current=store.get();
  if(!require('./serverOwners').isOwner(actor)||access?.mode!=='admin'||!row||row.isServerOwner||row.id===access.employeeId||!model.canEdit(row,access,all))fail('Only an administrator can delete another employee. Server owners cannot be deleted.',403);
  if(body.revision!==current.revision)fail('Employee data changed. Reload before deleting.',409);
  if(body.confirmation!==row.name)fail('Confirm the employee name before deleting.');
  if(busy.has(row.id))fail('This employee is already being deleted.',409);busy.add(row.id);
  try{
   const links=exists('employee_accounts')?db.prepare('SELECT uid,employee_id FROM employee_accounts').all().filter(link=>(store.resolveId?.(link.employee_id)||link.employee_id)===row.id):[];
   const emails=[normalize(row.loginId),normalize(row.username),normalize(row.email),normalize(row.companyEmail)].filter(Boolean),remote=await directory.list(true),uids=[...new Set([...links.map(link=>link.uid),...remote.filter(user=>emails.includes(normalize(user.email))).map(user=>user.uid)])];
   for(const uid of uids){const user=remote.find(value=>value.uid===uid),otherLink=exists('employee_accounts')&&db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(uid);if(otherLink&&(store.resolveId?.(otherLink.employee_id)||otherLink.employee_id)!==row.id)fail('A matching Firebase login belongs to another employee. Resolve the account link before deleting.',409);if(user&&require('./employees').ADMIN_EMAILS.has(normalize(user.email)))fail('Protected administrator Firebase accounts cannot be deleted from an employee profile.',403);if(user&&!links.some(link=>link.uid===uid)&&all.some(person=>person.id!==row.id&&[person.loginId,person.username,person.email,person.companyEmail].some(email=>normalize(email)===normalize(user.email))))fail('A matching login email is shared with another employee profile. Resolve the duplicate before deleting.',409);}
   await status.change(current.employees.find(person=>person.id===row.id),true,actor);
   try{for(const uid of uids){await directory.remove(uid);if(directory.get&&await directory.get(uid))throw Error('Firebase account still exists');}}catch(error){throw Object.assign(Error('The employee remains blocked. Login account deletion failed; retry deleting this employee.'),{status:502});}
   db.transaction(()=>{
    const latest=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data),target=latest.employees.find(person=>person.id===row.id);if(!target)fail('Employee no longer exists.',409);
    const at=new Date().toISOString(),parent=all.some(person=>person.id===row.reportsTo&&person.id!==row.id)?row.reportsTo:'';
    db.prepare('INSERT OR REPLACE INTO employee_deleted_profiles VALUES(?,?,?,?)').run(row.id,JSON.stringify({employee:target,links}),actor,at);
    for(const uid of uids)db.prepare('INSERT OR REPLACE INTO employee_deleted_account_users VALUES(?,?,?)').run(uid,row.id,at);
    latest.employees=latest.employees.filter(person=>person.id!==row.id).map(person=>({...person,...(person.reportsTo===row.id?{reportsTo:parent}:{}),...(person.membershipReporting?{membershipReporting:person.membershipReporting.map(scope=>({...scope,...(scope.reportsTo===row.id?{reportsTo:parent}:{})}))}:{})}));
    latest.revision++;latest.updatedAt=at;latest.updatedBy=actor;db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(latest));
    for(const table of ['employee_reporting','employee_membership_reporting'])if(exists(table))db.prepare('UPDATE '+table+' SET manager_id=? WHERE manager_id=?').run(parent,row.id);
    for(const table of ['employee_accounts','employee_reporting','employee_membership_reporting','employee_organization_nodes','employee_workspace_access','employee_avatars','employee_account_status_users'])if(exists(table))db.prepare('DELETE FROM '+table+' WHERE employee_id=?').run(row.id);
    if(exists('employee_accounts'))for(const link of links)db.prepare('DELETE FROM employee_accounts WHERE uid=?').run(link.uid);
   })();try{onChange();}catch{}return {id:row.id,name:row.name};
  }finally{busy.delete(row.id);}
 }
 return {remove};
}
module.exports={createEmployeeDeletion};
