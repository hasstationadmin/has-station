const path=require('node:path');
const usedActions="'passkey_registered','passkey_login','passkey_verified','totp_verified','recovery_code_used','recovery_completed','employee_account_first_enrollment'";
function accountUsed(db,uid){
 return !!db.prepare('SELECT 1 FROM passkey_credentials WHERE uid=? LIMIT 1').get(uid)||!!db.prepare(`SELECT 1 FROM passkey_audit WHERE uid=? AND action IN (${usedActions}) LIMIT 1`).get(uid);
}
function createWelcomeDeliveryGuard({db,security,now=Date.now}){
 db.exec(`CREATE TABLE IF NOT EXISTS account_welcome_delivery_guard(uid TEXT PRIMARY KEY,email TEXT NOT NULL,status TEXT NOT NULL,at INTEGER NOT NULL,message_id TEXT)`);
 const fail=message=>{throw Object.assign(Error(message),{code:'WELCOME_DELIVERY_BLOCKED',status:409});};
 const claim=db.transaction(user=>{
  if(!user||user.disabled||user.emailVerified||user.lastSignInTime||user.metadata?.lastSignInTime||accountUsed(security,user.uid))fail('This account has already been used or cannot receive a welcome email. Use account recovery if needed.');
  const email=String(user.email||'').trim().toLowerCase();if(!email)fail('Account email is unavailable.');
  const previous=db.prepare('SELECT * FROM account_welcome_delivery_guard WHERE uid=? OR email=? ORDER BY at DESC LIMIT 1').get(user.uid,email);
  // Unknown deliveries stay blocked until reconciled; never retry a possibly accepted message.
  if(previous&&(previous.status!=='sent'||now()-previous.at<60000))fail('A welcome email has already been sent or is awaiting delivery review.');
  db.prepare("INSERT INTO account_welcome_delivery_guard(uid,email,status,at) VALUES(?,?,'sending',?) ON CONFLICT(uid) DO UPDATE SET email=excluded.email,status='sending',at=excluded.at,message_id=NULL").run(user.uid,email,now());
 });
 return {claim:(user,options)=>claim.immediate(user,options),sent:(uid,id)=>db.prepare("UPDATE account_welcome_delivery_guard SET status='sent',message_id=?,at=? WHERE uid=?").run(id,now(),uid)};
}
function openWelcomeDeliveryGuard(){
 const Database=require('better-sqlite3');
 // Batch scripts must use the same configured data as the app, never a fresh local DB.
 const employeeFile=process.env.PBB_EMPLOYEE_DB_PATH||path.join(process.env.HAS_DATA_DIR||'/var/lib/has-station','EP.DB');
 const db=new Database(employeeFile,{fileMustExist:true}),security=new Database(path.join(path.dirname(employeeFile),'passkeys.db'),{readonly:true,fileMustExist:true});
 db.pragma('busy_timeout = 5000');
 return {...createWelcomeDeliveryGuard({db,security}),close(){security.close();db.close();}};
}
module.exports={accountUsed,createWelcomeDeliveryGuard,openWelcomeDeliveryGuard};
