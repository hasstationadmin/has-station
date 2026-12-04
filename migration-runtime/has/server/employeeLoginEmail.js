const normal=value=>String(value??'').trim().toLowerCase();
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
function createLoginEmailSync({store,directory,save}){
 const db=store.db,busy=new Set();
 db.exec('CREATE TABLE IF NOT EXISTS employee_login_email_pending(employee_id TEXT PRIMARY KEY,uid TEXT NOT NULL,old_email TEXT NOT NULL,new_email TEXT NOT NULL UNIQUE,actor TEXT NOT NULL,at TEXT NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS employee_login_email_audit(id INTEGER PRIMARY KEY,employee_id TEXT NOT NULL,uid TEXT NOT NULL,old_email TEXT NOT NULL,new_email TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL)');
 const clear=id=>db.prepare('DELETE FROM employee_login_email_pending WHERE employee_id=?').run(id);
 // Run the complete existing save validation without committing any local changes.
 const checked=Symbol('validated');
 function validate(req,email){try{db.transaction(()=>{save(req,email);throw checked;})();}catch(error){if(error!==checked)throw error;}}
 return async function change(req){
  const id=req.body?.id,changes=req.body?.changes;
  const row=store.get().employees.find(person=>person.id===id&&!person.mergedInto);
  if(!changes||!Object.hasOwn(changes,'username'))return save(req);
  const email=normal(changes.username),previous=normal(row?.loginId);
  // Existing aliases can remain until explicitly changed.
  if(email===previous)return save(req);
  if(!require('./serverOwners').isOwner(req.employeeAdmin))fail('Only the system owner can change login emails.',403);
  if(!row)fail('Employee no longer exists.',409);
  if(!email||email.length>254||!/^[a-z0-9][a-z0-9._+-]*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(email))fail('Enter a complete email address for the login email.');
  if(require('./employees').ADMIN_EMAILS.has(normal(row.loginId))||require('./employees').ADMIN_EMAILS.has(email))fail('Owner and administrator login emails cannot be changed here.',403);
  validate(req,email);
  if(busy.has(id)||db.prepare('SELECT 1 FROM employee_login_email_pending WHERE employee_id=? OR new_email=?').get(id,email))fail('A login email change is still pending. Contact the system administrator before retrying.',409);
  busy.add(id);
  let pending=false,user;
  try{
   if(!row.loginId)fail('This employee has no Firebase login email. Link their account first.');
   user=await directory.getByEmail(normal(row.loginId));
   if(!user||!user.providers.includes('password')&&!require('./employeePasswordAccount').isEmployeePasswordAccount(user,db))fail('No matching Firebase password account was found.');
   const link=db.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_accounts'").get()&&db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(user.uid);
   if(link&&(store.resolveId?.(link.employee_id)||link.employee_id)!==id)fail('The Firebase account is linked to a different employee.',409);
   const duplicate=await directory.getByEmail(email);
   if(duplicate&&duplicate.uid!==user.uid)fail('This email address is already used by another Firebase account.',409);
   // Persist recovery information before crossing the Firebase boundary.
   validate(req,email);
   const snapshot=JSON.stringify(store.get().employees.find(person=>person.id===id));
   db.prepare('INSERT INTO employee_login_email_pending VALUES(?,?,?,?,?,?)').run(id,user.uid,user.email,email,req.employeeAdmin.email,new Date().toISOString());pending=true;
   if(normal(user.email)!==email)await directory.setEmail(user.uid,email);
   const result=db.transaction(()=>{
    // Only this employee's own record must be unchanged across the Firebase call.
    if(JSON.stringify(store.get().employees.find(person=>person.id===id))!==snapshot)fail('This employee was changed while the login email was updating. Reload before saving.',409);
    const data=save(req,email);
    db.prepare('INSERT INTO employee_login_email_audit(employee_id,uid,old_email,new_email,actor,at) SELECT employee_id,uid,old_email,new_email,actor,at FROM employee_login_email_pending WHERE employee_id=?').run(id);
    clear(id);return data;
   })();
   pending=false;return result;
  }catch(error){
   if(pending){
    try{
     const current=await directory.get(user.uid);
     if(!current)throw Error('Account missing');
     if(normal(current.email)===email)await directory.setEmail(user.uid,user.email);
     else if(normal(current.email)!==normal(user.email))throw Error('Account changed elsewhere');
     clear(id);
    }catch{fail('Firebase email synchronization could not be completed. The change is recorded for administrator recovery; do not edit this account in Firebase until it is checked.',502);}
   }
   if(error.code==='auth/email-already-exists')fail('This email address is already used by another Firebase account.',409);
   if(error.code?.startsWith('auth/'))fail('Firebase could not update the login email. No profile changes were saved. Please retry.',502);
   throw error;
  }finally{busy.delete(id);}
 };
}
module.exports={createLoginEmailSync};
