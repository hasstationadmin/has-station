const {test}=require('node:test'),assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const Database=createRequire('/var/www/has-station/migration-runtime/package.json')('better-sqlite3');
const {createWelcomeDeliveryGuard,accountUsed}=require('../migration-runtime/has/server/welcomeDeliveryGuard.cjs');
function fixture(){
 const db=new Database(':memory:'),security=new Database(':memory:');
 db.exec('CREATE TABLE account_welcome_mail(uid TEXT,email TEXT,status TEXT,sent_at TEXT,message_id TEXT)');
 security.exec('CREATE TABLE passkey_credentials(uid TEXT);CREATE TABLE passkey_audit(uid TEXT,action TEXT)');
 let time=100000;const guard=createWelcomeDeliveryGuard({db,security,now:()=>time});
 return {db,security,guard,user:{uid:'u',email:'DINMALIK20@gmail.com'},advance:()=>time+=60001,close(){db.close();security.close();}};
}
test('bulk allows unused accounts that previously received a welcome email',()=>{
 for(const uid of ['u','old-uid']){const f=fixture();try{
 f.db.prepare('INSERT INTO account_welcome_mail VALUES(?,?,?,?,?)').run(uid,'dinmalik20@gmail.com','sent','2026-11-26','m');
 f.guard.claim(f.user);f.guard.sent('u','new');
 }finally{f.close();}}
});
test('used accounts cannot receive welcome mail even on explicit request or after deleting credentials',()=>{
 for(const action of ['passkey_registered','passkey_login','passkey_verified','totp_verified','recovery_code_used','recovery_completed','employee_account_first_enrollment']){const f=fixture();try{
 f.security.prepare('INSERT INTO passkey_audit VALUES(?,?)').run('u',action);
 assert.equal(accountUsed(f.security,'u'),true);
 assert.throws(()=>f.guard.claim(f.user,{requested:true}),{code:'WELCOME_DELIVERY_BLOCKED'});
 }finally{f.close();}}
 const f=fixture();try{f.security.prepare('INSERT INTO passkey_credentials VALUES(?)').run('u');assert.throws(()=>f.guard.claim(f.user));}finally{f.close();}
});
test('verified, disabled, missing and signed-in accounts are blocked',()=>{
 for(const patch of [{emailVerified:true},{disabled:true},{lastSignInTime:'2026-11-26'},{metadata:{lastSignInTime:'2026-11-26'}}]){const f=fixture();try{assert.throws(()=>f.guard.claim({...f.user,...patch}));assert.throws(()=>f.guard.claim(null));}finally{f.close();}}
});
test('concurrent and uncertain deliveries stay blocked; later bulk resends remain possible',()=>{
 const f=fixture();try{f.guard.claim(f.user);assert.throws(()=>f.guard.claim(f.user));f.advance();assert.throws(()=>f.guard.claim(f.user,{requested:true}));f.guard.sent('u','mail');assert.throws(()=>f.guard.claim(f.user));f.advance();f.guard.claim(f.user);}finally{f.close();}
});
