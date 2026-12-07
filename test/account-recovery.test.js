import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {createRequire} from 'node:module';
import express from 'express';
import rateLimit from 'express-rate-limit';
import {createPasskeyStore} from '../server/passkey-store.js';
import {createRecoveryStore,createRecoveryMailer,createRecoveryWorker,createExpiredAccountRebuilder,createAutomaticRecoveryCheck,registerRecoveryPublic,registerRecoveryReview} from '../server/account-recovery.js';
import {registerWelcomeHelp} from '../server/welcome-help.js';
import {createLostPasskeyRecovery,registerPasskeyRecoveryConfirmation} from '../server/lost-passkey.js';
import {registerAdminAccountRecreation} from '../server/admin-account-recreation.js';
const require=createRequire(import.meta.url),Database=require('better-sqlite3');
const owner={uid:'owner',email:'lake@mu.com'},origin='https://has-station.com';
function mailPart(raw,type){const part=raw.split('Content-Type: text/'+type+'; charset=UTF-8')[1];assert(part,'MIME '+type+' part');const encoded=part.split('\r\n\r\n')[1].split('\r\n--')[0];return Buffer.from(encoded.replace(/\s/g,''),'base64').toString('utf8');}
const fields=(changes={})=>({requestId:crypto.randomUUID(),email:'employee@example.test',fullName:'Test Employee',station:'LAX',account:'OPS',eid:'100001',reason:'Unable to use my email to sign in.',issue:'email-access',...changes});
function basic(t){const db=new Database(':memory:');t.after(()=>db.close());const store=createRecoveryStore({db,isAdmin:u=>u.email===owner.email});return{db,store};}
test('closure notifications retain each closure note across reopen, retries and repeated closes',async t=>{
 let now=Date.now();const {db,store}=basic(t),record=store.create(fields({issue:'other'}));db.prepare("UPDATE account_recovery_mail SET status='sent'").run();
 const first=store.close(owner,record.id,{revision:record.revision,note:'First resolution provided separately.'});const reopened=store.reopen(owner,record.id,{revision:first.revision});store.close(owner,record.id,{revision:reopened.revision,note:'Second resolution after the follow-up.'});
 const jobs=db.prepare("SELECT * FROM account_recovery_mail WHERE kind='closed'").all();assert.equal(jobs.length,2);assert.notEqual(jobs[0].id,jobs[1].id);assert.equal(JSON.parse(jobs[0].payload).closure.note,'First resolution provided separately.');
 const deliveries=[];let failFirst=true;const worker=createRecoveryWorker({store,firebase:{},employees:{},passkeys:{},intervalMs:0,now:()=>now,send:async(job,snapshot)=>{if(failFirst){failFirst=false;throw Error('Temporary delivery failure');}deliveries.push({id:job.id,note:snapshot.closure.note,email:snapshot.fields.email});return 'sent-'+job.id;}});t.after(()=>worker.close());
 await worker.flush();now+=31000;await worker.flush();await worker.flush();assert.equal(deliveries.length,2);assert.deepEqual(new Set(deliveries.map(row=>row.note)),new Set(['First resolution provided separately.','Second resolution after the follow-up.']));assert(deliveries.every(row=>row.email==='employee@example.test'));assert.equal(db.prepare("SELECT COUNT(*) n FROM account_recovery_mail WHERE kind='closed' AND status='sent'").get().n,2);
});
test('recovery emails share the HTML design and preserve recipients, reply routes and closure text',async()=>{
 const messages=[];let sendCalls=0;const record={id:'case',reference:'AR-TEST',status:'approved',fields:{name:'Example Employee',station:'SFO',account:'VS',email:'employee@example.test',reason:'Unable to create a passkey.',issue:'Other login issue',eid:'91957'},approvals:[{note:'Use Safari to create your passkey.'}],closure:{at:'2026-11-30T20:00:00Z',note:'Resolved separately. <b>Employee confirmed access.</b>'},emailChange:{uid:'login',oldEmail:'old@example.test',newEmail:'new@example.test'}};
 const send=createRecoveryMailer({firebase:{getUser:async()=>({email:'old@example.test'}),generateVerifyAndChangeEmailLink:async()=> 'https://example.test/verify?code=test&mode=verify'},getClient:()=>({sender:'sender@example.test',userId:'me',gmail:{users:{messages:{list:async()=>({data:{messages:[{id:'already-sent'}]}}),send:async body=>{sendCalls++;messages.push(Buffer.from(body.requestBody.raw,'base64url').toString());return {data:{id:'sent-'+sendCalls}};}}}}})});
 for(const kind of ['submitted','decision','closed','verification','completed'])await send({id:'case-'+kind,kind,attempts:1},record);
 for(const raw of messages){assert.match(raw,/multipart\/alternative/);const html=mailPart(raw,'html');assert.match(html,/OPERATIONS PLATFORM/);assert.match(html,/HAS-STATION \/ ACCOUNT RECOVERY/);assert.match(html,/Need assistance\? Reply to this email/);assert.doesNotMatch(html,/Do not reply to this email/);}
 assert.match(messages[0],/To: admin@has-station.com\r\nReply-To: employee@example.test/);assert.match(messages[2],/To: employee@example.test\r\nReply-To: admin@has-station.com/);assert.match(mailPart(messages[2],'plain'),/Resolved separately/);assert.match(mailPart(messages[2],'html'),/&lt;b&gt;Employee/);assert.match(mailPart(messages[3],'html'),/https:\/\/example.test\/verify\?code=test&amp;mode=verify/);
 assert.equal(await send({id:'case-closed',kind:'closed',attempts:2},record),'already-sent');assert.equal(sendCalls,5);
});
test('Case close records a resolution and queues one employee notification without account recovery',t=>{
 const f=basic(t),record=f.store.create(fields({issue:'other'})),queued=f.db.prepare('SELECT COUNT(*) n FROM account_recovery_mail').get().n;
 assert.equal(f.store.read(owner,record.id).canClose,true);
 const closed=f.store.close(owner,record.id,{revision:record.revision,note:'Handled separately with the employee.'},{id:'owner-profile',name:'Owner'});
 assert.equal(closed.status,'completed');assert.equal(closed.canClose,false);assert.equal(closed.canReview,false);assert.equal(closed.history.at(-1).action,'close');assert.equal(closed.closure.actorUid,owner.uid);assert.equal(closed.identityVerification,'required');assert.equal(closed.rebuild,undefined);assert.equal(closed.emailChange,undefined);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM account_recovery_mail').get().n,queued+1);
 assert.throws(()=>f.store.close(owner,record.id,{revision:record.revision,note:'Already handled separately.'}),{status:409});
});
test('Case close rejects unauthorized, stale, incomplete and active recovery operations',t=>{
 const f=basic(t),record=f.store.create(fields({issue:'other'})),body={revision:record.revision,note:'Handled separately with the employee.'};
 assert.throws(()=>f.store.close({uid:'other',email:'other@example.test'},record.id,body),{status:403});assert.throws(()=>f.store.close({...owner,previewEmployeeId:'employee'},record.id,body),{status:403});assert.throws(()=>f.store.close(owner,record.id,{...body,revision:999}),{status:409});assert.throws(()=>f.store.close(owner,record.id,{...body,note:'short'}),{status:400});
 for(const state of [{automation:{status:'checking'}},{rebuild:{state:'queued'}},{emailChange:{state:'awaiting-verification'}},{passkeyReset:{state:'awaiting-confirmation'}}]){const next={...record,...state};f.store.put(next);assert.equal(f.store.read(owner,record.id).canClose,false);assert.throws(()=>f.store.close(owner,record.id,body),{status:409});}
});
test('Case close HTTP requires the real owner and a fresh passkey, and only updates the case',async t=>{
 const f=setup(t),record=f.store.create(fields({issue:'other'})),app=express();app.use(express.json());
 f.passkeys.recentPasskey=(_,token)=>{if(token!=='fresh')throw Object.assign(Error('Verify your passkey again.'),{status:401,code:'PASSKEY_REAUTH_REQUIRED'});};
 registerRecoveryReview(app,{...f,authenticate:async req=>req.get('viewer')?{uid:'other',email:'other@example.test'}:{...owner,...(req.get('preview')?{previewEmployeeId:'employee'}:{})},readToken:req=>req.get('recent'),flush:async()=>{throw Error('Closing must not start recovery work');}});
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>{server.closeAllConnections();server.close();});
 const call=(headers={})=>fetch('http://127.0.0.1:'+server.address().port+'/account-recovery-api/'+record.id+'/close',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({revision:record.revision,note:'Already resolved with the employee separately.'})});
 assert.equal((await call({viewer:'other',recent:'fresh'})).status,403);assert.equal((await call({preview:'1',recent:'fresh'})).status,403);assert.equal((await call()).status,401);
 const response=await call({recent:'fresh'});assert.equal(response.status,200);assert.equal((await response.json()).status,'completed');assert(f.users.has('old'));assert.equal(f.sent.length,0);assert.equal((await call({recent:'fresh'})).status,409);
});
test('manual Case close can be reopened with full history and no recovery side effects',t=>{
 const f=basic(t),record=f.store.create(fields({issue:'other'})),closed=f.store.close(owner,record.id,{revision:record.revision,note:'Handled separately with the employee.'}),queued=f.db.prepare('SELECT COUNT(*) n FROM account_recovery_mail').get().n;
 assert.equal(closed.canReopen,true);assert.throws(()=>f.store.reopen({uid:'other',email:'other@example.test'},record.id,{revision:closed.revision}),{status:403});assert.throws(()=>f.store.reopen({...owner,previewEmployeeId:'employee'},record.id,{revision:closed.revision}),{status:403});assert.throws(()=>f.store.reopen(owner,record.id,{revision:record.revision}),{status:409});
 const reopened=f.store.reopen(owner,record.id,{revision:closed.revision});assert.equal(reopened.status,'pending');assert.equal(reopened.automation.status,'manual');assert.equal(reopened.canClose,true);assert.equal(reopened.canReopen,false);assert.equal(reopened.canReview,true);assert.equal(reopened.closure,undefined);assert.deepEqual(reopened.history.slice(-2).map(event=>event.action),['close','reopen']);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM account_recovery_mail').get().n,queued);
 assert.throws(()=>f.store.reopen(owner,record.id,{revision:reopened.revision}),{status:409});const closedAgain=f.store.close(owner,record.id,{revision:reopened.revision,note:'Resolved separately after the follow-up.'});assert.equal(closedAgain.canReopen,true);assert.deepEqual(closedAgain.history.slice(-3).map(event=>event.action),['close','reopen','close']);
 delete closedAgain.closure;f.store.put(closedAgain);assert.equal(f.store.read(owner,record.id).canReopen,false);assert.throws(()=>f.store.reopen(owner,record.id,{revision:closedAgain.revision}),{status:409});
});
function setup(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 const employees=require('../migration-runtime/has/server/employees').createEmployeeStore(db,{seed:[{id:'owner',name:'Owner',loginId:owner.email,position:'Business Manager',station:'LAX',account:'OPS',attach:false,detach:false,spotter:false},{id:'employee',name:'Test Employee',code:'100001',loginId:'employee@example.test',email:'employee@example.test',username:'employee@example.test',position:'Agent',station:'LAX',account:'OPS',attach:false,detach:false,spotter:false}],importCatalog:false});
 const passkeys=createPasskeyStore({filename:':memory:',origin});t.after(()=>passkeys.close());
 const users=new Map([['old',{uid:'old',email:'employee@example.test',emailVerified:false,disabled:false,providers:['password'],providerData:[{providerId:'password'}],lastSignInTime:null}]]),sent=[],revoked=[];
 const missing=()=>Object.assign(Error('Missing'),{code:'auth/user-not-found'});
 const firebase={getUser:async uid=>{if(!users.has(uid))throw missing();return users.get(uid);},getUserByEmail:async email=>{const user=[...users.values()].find(user=>user.email===email);if(!user)throw missing();return user;},revokeRefreshTokens:async uid=>revoked.push(uid),generateVerifyAndChangeEmailLink:async()=> 'https://example.test/verify-new-email'};
 const directory={get:async uid=>users.get(uid)||null,getByEmail:async email=>[...users.values()].find(user=>user.email===email)||null,list:async()=>[...users.values()],remove:async uid=>users.delete(uid),create:async user=>{const result={...user,emailVerified:false,providers:['password'],providerData:[{providerId:'password'}]};users.set(user.uid,result);return result;},setDisabled:async(uid,value)=>{users.get(uid).disabled=value;},passwordResetLink:async()=> 'https://example.test/set-password',verificationLink:async()=> 'https://example.test/verify-welcome'};
 const welcome=require('../migration-runtime/has/server/accountWelcome').createAccountWelcome({db,directory,key:Buffer.alloc(32,7),intervalMs:0,send:async message=>{sent.push(message);return 'welcome-'+sent.length;},failureGetClient:()=>({gmail:{users:{messages:{list:async()=>({data:{}}),get:async()=>({data:{payload:{headers:[{name:'Message-ID',value:'<test@example.test>'}]}}}),send:async()=>({data:{id:'failure-notice'}})}}},userId:'me'})});t.after(()=>welcome.close());
 const processor=require('../migration-runtime/has/server/employeeProcessing').createEmployeeProcessor({store:employees,directory,welcome});
 db.exec('CREATE TABLE employee_reporting(employee_id TEXT PRIMARY KEY,manager_id TEXT NOT NULL);CREATE TABLE employee_organization_nodes(employee_id TEXT PRIMARY KEY,unassigned INTEGER NOT NULL DEFAULT 0)');
 db.prepare('INSERT INTO employee_accounts VALUES(?,?,?,?)').run('old','employee','password',new Date().toISOString());
 const store=createRecoveryStore({db,isAdmin:u=>u.email===owner.email}),profiles={linked:user=>employees.get().employees.find(row=>row.id===user.uid)};
 return{db,employees,passkeys,users,sent,revoked,firebase,directory,welcome,processor,store,profiles};
}
const approval=(record,extra={})=>({revision:record.revision,action:'approve',note:'Employee identity confirmed by callback.',identityVerified:true,identityNote:'Verified employee through company callback.',...extra});

function lostFixture(t,changes={}){
 const f=setup(t),mails=[];f.users.get('old').emailVerified=true;
 f.passkeys.db.prepare('INSERT INTO passkey_credentials(id,uid,public_key,counter,transports,name,created) VALUES(?,?,?,?,?,?,?)').run('old-key','old',Buffer.from('test'),0,'[]','Lost phone',Date.now());
 let time=Date.now();
 const recovery=createLostPasskeyRecovery({...f,key:Buffer.alloc(32,9),now:()=>time,getClient:()=>({userId:'me',sender:'sender@example.test',gmail:{users:{messages:{send:async body=>{mails.push(Buffer.from(body.requestBody.raw,'base64url').toString());return {data:{id:'sent-'+mails.length}};},list:async()=>({data:{messages:[]}})}}}})});
 const record=f.store.create(fields({issue:'lost-passkey',reason:undefined,fullName:'Employee Different Spelling',...changes}));
 const worker=createRecoveryWorker({...f,lostPasskeys:recovery,now:()=>time,intervalMs:0,send:(job,r)=>job.kind.startsWith('passkey-')?recovery.send(job,r):Promise.resolve('admin-mail')});t.after(()=>worker.close());
 const token=()=>mailPart(mails.find(mail=>mail.includes('Subject: Confirm')),'plain').match(/#passkey-reset=([^\s]+)/)[1];
 return {...f,recovery,record,worker,mails,token,advance:ms=>time+=ms};
}

test('lost passkey: name mismatch is auxiliary, email confirmation resets security exactly once and preserves employee/password',async t=>{
 const f=lostFixture(t);await f.worker.flush();let r=f.store.get(f.record.id);
 assert.equal(r.passkeyReset.state,'awaiting-confirmation');assert.equal(r.passkeyReset.nameMatches,false);
 assert.equal(f.passkeys.db.prepare('SELECT count(*) n FROM passkey_credentials').get().n,1);assert.equal(f.revoked.length,0);
 await f.recovery.confirm(f.token());r=f.store.get(f.record.id);assert.equal(r.status,'completed');
 assert.equal(f.passkeys.db.prepare('SELECT count(*) n FROM passkey_credentials').get().n,0);assert.deepEqual(f.revoked,['old']);
 assert(f.passkeys.db.prepare('SELECT 1 FROM passkey_enrollment_grants WHERE uid=?').get('old'));
 const login={uid:'old',email:'employee@example.test',emailVerified:true,provider:'password',authTime:Math.floor(Date.now()/1000)+1};
 assert.equal(f.passkeys.status(login,'').enrollmentApproved,true);
 assert((await f.passkeys.registrationOptions(login,'new-browser','')).options.challenge);
 assert.equal(f.users.size,1);assert.equal(f.employees.get().employees.find(row=>row.id==='employee').loginId,'employee@example.test');
 f.passkeys.db.prepare('INSERT INTO passkey_credentials(id,uid,public_key,counter,transports,name,created) VALUES(?,?,?,?,?,?,?)').run('new-key','old',Buffer.from('test'),0,'[]','New phone',Date.now());
 await f.recovery.confirm(f.token());assert.equal(f.passkeys.db.prepare('SELECT count(*) n FROM passkey_credentials').get().n,1);assert.equal(f.revoked.length,1);
 await f.worker.flush();assert(f.mails.some(mail=>mail.includes('Subject: HAS-Station passkeys reset')));
});

for(const field of ['eid','station','account','email'])test('lost passkey refuses incorrect '+field+' without changing credentials',async t=>{
 const f=lostFixture(t,{[field]:field==='email'?'other@example.test':'WRONG'});await f.worker.flush();
 const r=f.store.get(f.record.id);assert.equal(r.passkeyReset,undefined);assert.equal(r.automation.status,'manual');assert.equal(f.mails.length,0);
 assert.equal(f.passkeys.db.prepare('SELECT count(*) n FROM passkey_credentials').get().n,1);
});

test('lost passkey confirmation expires, rejects tampering and detects changed security settings',async t=>{
 const f=lostFixture(t);await f.worker.flush();const token=f.token();
 await assert.rejects(f.recovery.confirm(token.slice(0,-1)+(token.endsWith('a')?'b':'a')),{status:400});
 f.passkeys.db.prepare('UPDATE passkey_credentials SET counter=counter+1 WHERE id=?').run('old-key');
 await assert.rejects(f.recovery.confirm(token),{status:409});assert.equal(f.revoked.length,0);
 f.advance(31*60000);await assert.rejects(f.recovery.confirm(token),{status:410});await f.worker.flush();assert.equal(f.store.get(f.record.id).passkeyReset.state,'expired');
 assert.equal(f.passkeys.db.prepare('SELECT count(*) n FROM passkey_credentials').get().n,1);
});

test('lost passkey uses the approved request EID when the employee profile code differs',async t=>{
 const f=lostFixture(t);originalAccount(f);
 const data=JSON.parse(f.db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data);data.employees.find(row=>row.id==='employee').code='PROFILE-CODE';
 f.db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(data));
 await f.worker.flush();assert.equal(f.store.get(f.record.id).passkeyReset.state,'awaiting-confirmation');
});

test('lost passkey does not reset an account whose registered email changed after the confirmation was sent',async t=>{
 const f=lostFixture(t);await f.worker.flush();f.users.get('old').email='changed@example.test';
 await assert.rejects(f.recovery.confirm(f.token()),{status:409});assert.equal(f.revoked.length,0);
 assert.equal(f.passkeys.db.prepare('SELECT count(*) n FROM passkey_credentials').get().n,1);
});

test('lost passkey revocation failure can retry without losing credentials',async t=>{
 const f=lostFixture(t);await f.worker.flush();const revoke=f.firebase.revokeRefreshTokens;
 f.firebase.revokeRefreshTokens=async()=>{throw Error('offline');};await assert.rejects(f.recovery.confirm(f.token()));
 assert.equal(f.passkeys.db.prepare('SELECT count(*) n FROM passkey_credentials').get().n,1);
 f.firebase.revokeRefreshTokens=revoke;await f.recovery.confirm(f.token());assert.equal(f.store.get(f.record.id).status,'completed');
});

test('lost passkey resumes completion after security reset commits but request update is interrupted',async t=>{
 const f=lostFixture(t);await f.worker.flush();const put=f.store.put;let interrupt=true;
 f.store.put=r=>{if(r.status==='completed'&&interrupt){interrupt=false;throw Error('interrupted request update');}return put(r);};
 await assert.rejects(f.recovery.confirm(f.token()));assert.equal(f.passkeys.db.prepare('SELECT count(*) n FROM passkey_credentials').get().n,0);
 await f.worker.flush();assert.equal(f.store.get(f.record.id).status,'completed');assert.equal(f.revoked.length,1);
 assert.equal(f.passkeys.db.prepare('SELECT count(*) n FROM passkey_recovery_resets').get().n,1);
});

test('passkey confirmation requires same-origin POST; opening links cannot reset credentials',async t=>{
 const f=lostFixture(t);await f.worker.flush();const app=express();app.use(express.json());registerPasskeyRecoveryConfirmation(app,{recovery:f.recovery,rateLimit,origin});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));const url='http://127.0.0.1:'+server.address().port+'/login-support-api/passkey-confirm';
 assert.equal((await fetch(url)).status,404);
 assert.equal((await fetch(url,{method:'POST',headers:{Origin:'https://other.test','Content-Type':'application/json'},body:JSON.stringify({token:f.token()})})).status,403);
 assert.equal(f.revoked.length,0);
 assert.equal((await fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:f.token()})})).status,200);
 assert.equal(f.store.get(f.record.id).status,'completed');
});

test('expired verification recovery treats a different name as auxiliary and still requires the original EID',async t=>{
 const f=setup(t);originalAccount(f);const check=createAutomaticRecoveryCheck(f);
 const r=f.store.create(fields({issue:'verification-expired',fullName:'Employee With Different Name'}));
 assert.equal((await check(r)).nameMatches,false);
 await assert.rejects(check({...r,fields:{...r.fields,eid:'WRONG'}}),{status:409});
});

test('failed passkey recovery recreates a used login only after fresh administrator approval and retains its employee profile',async t=>{
 const f=lostFixture(t),record=f.store.create(fields({issue:'passkey-rebuild',fullName:'Different Name',reason:undefined}));
 const app=express(),authTime=Math.floor(Date.now()/1000),actor={...owner,authTime,provider:'password'},token='fresh-admin-session',at=Date.now();app.use(express.json());
 f.passkeys.db.prepare('INSERT INTO passkey_sessions(id,uid,auth_time,kind,created,expires,last_activity,verified_at,factor) VALUES(?,?,?,?,?,?,?,?,?)').run(crypto.createHash('sha256').update(token).digest('hex'),owner.uid,authTime,'full',at,at+3600000,at,at,'passkey');
 registerRecoveryReview(app,{...f,authenticate:async()=>actor,readToken:req=>req.get('X-Test-Session')||'',flush:async()=>{}});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const call=(body,session=token)=>fetch('http://127.0.0.1:'+server.address().port+'/account-recovery-api/'+record.id+'/decision',{method:'POST',headers:{'Content-Type':'application/json','X-Test-Session':session},body:JSON.stringify(body)});
 const body=approval(record,{employeeId:'employee',recreateConfirmed:true});
 assert.notEqual((await call(body,'')).status,200);assert.equal((await call({...body,identityVerified:false})).status,400);assert(f.users.has('old'));
 const approved=await call(body);assert.equal(approved.status,200);assert.equal((await approved.json()).rebuild.allowUsed,true);
 const before=f.employees.get().employees.find(row=>row.id==='employee');
 await createExpiredAccountRebuilder(f)(f.store.get(record.id));assert.equal(f.store.get(record.id).status,'completed');assert.equal(f.users.has('old'),false);
 assert.equal(f.passkeys.db.prepare('SELECT count(*) n FROM passkey_credentials WHERE uid=?').get('old').n,0);
 const after=f.employees.get().employees.find(row=>row.id==='employee');for(const field of ['id','name','code','station','account','position'])assert.equal(after[field],before[field]);
 assert.equal(f.sent.length,1);assert.equal(f.sent[0].password,undefined);assert(f.sent[0].passwordSetupLink);
});

test('allowUsed flag cannot bypass administrator identity verification for account recreation',async t=>{
 const f=lostFixture(t),record=f.store.create(fields({issue:'passkey-rebuild'}));
 record.rebuild={employeeId:'employee',oldUid:'old',email:'employee@example.test',operationId:crypto.randomUUID(),actor:owner,state:'queued',oldDeleted:false,allowUsed:true};f.store.put(record);
 await assert.rejects(createExpiredAccountRebuilder(f)(record),{status:403});assert(f.users.has('old'));
});

async function adminRecreationFixture(t){
 const f=lostFixture(t),app=express(),authTime=Math.floor(Date.now()/1000),actor={...owner,authTime,provider:'password'},token='admin-recreate-session',at=Date.now();app.use(express.json());
 f.passkeys.db.prepare('INSERT INTO passkey_sessions(id,uid,auth_time,kind,created,expires,last_activity,verified_at,factor) VALUES(?,?,?,?,?,?,?,?,?)').run(crypto.createHash('sha256').update(token).digest('hex'),owner.uid,authTime,'full',at,at+3600000,at,at,'passkey');
 registerAdminAccountRecreation(app,{...f,authenticate:async req=>req.get('X-Role')==='other'?{uid:'other',email:'other@example.test'}:{...actor,...(req.get('X-Preview')?{previewEmployeeId:'employee'}:{})},readToken:req=>req.get('X-Session')||'',flush:async()=>{}});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const call=async(body,headers={},id='employee')=>{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/employee-security-api/recreate/'+id,{method:body?'POST':'GET',headers:{'X-Session':token,'Content-Type':'application/json',...headers},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,body:await response.json()};
 };
 return {...f,call};
}

test('Login support Re-Create deletes and recreates the selected login, sends Welcome Email, preserves profile and deduplicates repeated requests',async t=>{
 const f=await adminRecreationFixture(t),before=f.employees.get().employees.find(row=>row.id==='employee'),selected=await f.call();assert.equal(selected.status,200);
 const body={requestId:crypto.randomUUID(),version:selected.body.version,confirmation:selected.body.email};
 const started=await f.call(body);assert.equal(started.status,200);assert.equal(started.body.state,'queued');assert(f.users.has('old'));
 await createExpiredAccountRebuilder(f)(f.store.get(body.requestId));
 const again=await f.call(body);assert.equal(again.body.state,'completed');assert.equal(again.body.welcomeEmailSent,true);
 assert.equal(f.users.has('old'),false);assert.equal(f.users.size,1);assert.equal(f.sent.length,1);assert(f.sent[0].passwordSetupLink);
 const after=f.employees.get().employees.find(row=>row.id==='employee');for(const name of ['id','name','code','station','account','position'])assert.equal(after[name],before[name]);
 assert.equal((await f.call()).body.operation.state,'completed');
});

test('Login support Re-Create denies non-owner, preview, stale passkey, protected account and changed target version',async t=>{
 const f=await adminRecreationFixture(t),selected=await f.call(),body={requestId:crypto.randomUUID(),version:selected.body.version,confirmation:selected.body.email};
 assert.equal((await f.call(null,{'X-Role':'other'})).status,403);assert.equal((await f.call(body,{'X-Preview':'1'})).status,403);
 assert.notEqual((await f.call(body,{'X-Session':''})).status,200);assert.equal((await f.call(null,{},'owner')).status,403);
 assert.equal((await f.call({...body,version:'stale'})).status,409);assert.equal((await f.call({...body,confirmation:'wrong@example.test'})).status,409);
 assert(f.users.has('old'));assert.equal(f.sent.length,0);
});

test('Login support Re-Create retries an interrupted deletion using the same durable request',async t=>{
 const f=await adminRecreationFixture(t),selected=await f.call(),body={requestId:crypto.randomUUID(),version:selected.body.version,confirmation:selected.body.email};await f.call(body);
 const remove=f.directory.remove;let interrupted=true;
 f.directory.remove=async uid=>{await remove(uid);if(interrupted){interrupted=false;throw Error('Interrupted after deletion');}};
 const worker=createRecoveryWorker({...f,recreate:createExpiredAccountRebuilder(f),send:async()=> 'mail',intervalMs:0});t.after(()=>worker.close());
 await worker.flush();assert.equal(f.store.get(body.requestId).rebuild.state,'failed');assert.equal((await f.call()).body.operation.state,'failed');
 assert.equal((await f.call(body)).body.state,'queued');await worker.flush();assert.equal(f.store.get(body.requestId).status,'completed');assert.equal(f.sent.length,1);assert.equal(f.users.size,1);
});

test('verified email and password-only attempts do not block Welcome Email resend before security setup',async t=>{
 const f=setup(t),app=express(),sent=[];f.users.get('old').metadata={lastSignInTime:new Date().toISOString()};
 app.use(express.json());registerWelcomeHelp(app,{...f,origin,rateLimit,send:async message=>sent.push(message)});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const response=await fetch('http://127.0.0.1:'+server.address().port+'/login-support-api/welcome',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:'employee@example.test'})});
 assert.equal(response.status,200);assert.equal(sent.length,1);
});

test('password-only attempts remain eligible for automatic expired-link recovery',async t=>{
 const f=setup(t);originalAccount(f);f.users.get('old').metadata={lastSignInTime:new Date().toISOString()};
 const record=f.store.create(fields({issue:'verification-expired'})),check=createAutomaticRecoveryCheck(f);
 const worker=createRecoveryWorker({...f,automaticCheck:check,recreate:createExpiredAccountRebuilder({...f,verifyAutomatic:check}),send:async()=> 'mail',intervalMs:0});t.after(()=>worker.close());
 await worker.flush();assert.equal(f.store.get(record.id).status,'completed');assert.equal(f.sent.length,1);
});

for(const point of ['delete','cleanup'])test('automatic recovery resumes after interruption during '+point,async t=>{
 const f=setup(t);originalAccount(f);const record=f.store.create(fields({issue:'verification-expired'})),check=createAutomaticRecoveryCheck(f);
 record.automation={status:'checking'};f.store.put(record);f.store.autoApprove(record.id,await check(record));
 const remove=f.directory.remove,cleanup=f.passkeys.deleteAccount;let interrupt=true;
 if(point==='delete')f.directory.remove=async uid=>{await remove(uid);if(interrupt){interrupt=false;throw Error('Connection lost after deletion');}};
 else f.passkeys.deleteAccount=(...args)=>{if(interrupt){interrupt=false;throw Error('Interrupted cleanup');}return cleanup(...args);};
 const recreate=createExpiredAccountRebuilder({...f,verifyAutomatic:check});
 await assert.rejects(recreate(f.store.get(record.id)));
 assert(f.store.get(record.id).rebuild.deletionStartedAt);assert.equal(f.users.has('old'),false);
 await recreate(f.store.get(record.id));assert.equal(f.store.get(record.id).status,'completed');assert.equal(f.sent.length,1);assert.equal(f.users.size,1);
});

test('a missing login without recorded deletion is not treated as an authorized completed deletion',async t=>{
 const f=setup(t),record=f.store.create(fields({issue:'verification-expired'}));
 record.rebuild={employeeId:'employee',oldUid:'old',email:'employee@example.test',operationId:crypto.randomUUID(),actor:owner,state:'queued',oldDeleted:false};f.store.put(record);f.users.delete('old');
 await assert.rejects(createExpiredAccountRebuilder(f)(record),{status:409});assert.equal(f.sent.length,0);
});

test('email synchronization failures are visible, notify admin once, and resume without resending verification',async t=>{
 const f=setup(t),record=f.store.create(fields()),change={employeeId:'employee',uid:'old',oldEmail:'employee@example.test',newEmail:'new@example.test',state:'awaiting-verification',actor:owner.email};
 f.store.decide(owner,record.id,approval(record),f.profiles.linked(owner),change);
 Object.assign(f.users.get('old'),{email:'new@example.test',emailVerified:true});
 let time=Date.now(),offline=true;const revoke=f.firebase.revokeRefreshTokens,mails=[];
 f.firebase.revokeRefreshTokens=async uid=>{if(offline)throw Error('offline');return revoke(uid);};
 const worker=createRecoveryWorker({...f,now:()=>time,send:async job=>{mails.push(job.kind);return 'mail';},intervalMs:0});t.after(()=>worker.close());
 await worker.flush();let result=f.store.read(owner,record.id);
 assert.equal(result.emailChange.sync.status,'failed');assert(result.emailChange.verificationConfirmedAt);assert.equal(result.canRetryEmailSync,true);assert.equal(result.canResendVerification,false);
 assert.equal(mails.includes('verification'),false);assert.equal(mails.filter(k=>k==='attention').length,1);
 time+=31000;await worker.flush();assert.equal(mails.filter(k=>k==='attention').length,1);
 offline=false;time+=61000;await worker.flush();result=f.store.get(record.id);
 assert.equal(result.status,'completed');assert.equal(result.emailChange.sync.status,'completed');assert.deepEqual(f.revoked,['old']);assert.equal(mails.filter(k=>k==='completed').length,1);
});

test('changed employee links produce an actionable synchronization error and preserve employee details',async t=>{
 const f=setup(t),record=f.store.create(fields()),change={employeeId:'employee',uid:'old',oldEmail:'employee@example.test',newEmail:'new@example.test',state:'awaiting-verification',actor:owner.email};
 f.store.decide(owner,record.id,approval(record),f.profiles.linked(owner),change);Object.assign(f.users.get('old'),{email:'new@example.test',emailVerified:true});
 f.db.prepare('DELETE FROM employee_accounts WHERE uid=?').run('old');
 const worker=createRecoveryWorker({...f,send:async()=> 'mail',intervalMs:0});t.after(()=>worker.close());await worker.flush();
 assert.match(f.store.get(record.id).emailChange.sync.error,/account link/);assert.equal(f.employees.get().employees.find(p=>p.id==='employee').loginId,change.oldEmail);
});

test('public request validates required data, deduplicates retries, queues admin mail and restricts reviewer visibility',t=>{
 const {store,db}=basic(t),body=fields();const record=store.create(body);assert.equal(record.status,'pending');assert.equal(record.identityVerification,'required');
 assert.equal(store.create(body).id,record.id);assert.equal(db.prepare('SELECT count(*) n FROM account_recovery_mail').get().n,1);
 assert.throws(()=>store.create({...body,reason:'Different request details'}),{status:409});
 for(const key of ['email','fullName','station','account','eid','reason'])assert.throws(()=>store.create(fields({[key]:''})));
 assert.throws(()=>store.create(fields({fullName:'Name\r\nInjected: header'})));
 assert.throws(()=>store.create(fields({issue:'locked'})));
 assert.throws(()=>store.list({uid:'stranger',email:'stranger@example.test'}),{status:403});
 assert.throws(()=>store.list({...owner,previewEmployeeId:'employee'}),{status:403});
 assert.equal(store.list(owner).requests[0].canReview,true);
});

function originalAccount(f){
 const id=crypto.randomUUID(),operationId=crypto.randomUUID(),at=new Date().toISOString();
 f.db.exec('CREATE TABLE new_access_requests(id TEXT PRIMARY KEY,data TEXT NOT NULL)');
 f.db.prepare('INSERT INTO new_access_requests VALUES(?,?)').run(id,JSON.stringify({id,status:'completed',fields:{email:'employee@example.test',name:'Test Employee',station:'LAX',account:'OPS',eid:'100001'}}));
 f.db.prepare('INSERT INTO employee_account_creation(operation_id,uid,email,actor,intent,status,employee_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)').run(operationId,'old','employee@example.test',owner.uid,JSON.stringify({requestId:id}),'complete','employee',at,at);
 f.db.prepare("INSERT INTO account_welcome_mail(operation_id,request_id,uid,email,payload,status) VALUES(?,?,?,?,?,'sent')").run(operationId,id,'old','employee@example.test','historical-encrypted-payload');
}
test('matching original approved account data automatically recreates an unverified login and sends Welcome Email',async t=>{
 const f=setup(t);originalAccount(f);const record=f.store.create(fields({issue:'verification-expired'}));
 const automaticCheck=createAutomaticRecoveryCheck(f),recreate=createExpiredAccountRebuilder({...f,verifyAutomatic:automaticCheck});
 const worker=createRecoveryWorker({...f,automaticCheck,recreate,send:async()=> 'notification',intervalMs:0});t.after(()=>worker.close());
 await worker.flush();const result=f.store.get(record.id);assert.equal(result.status,'completed');assert.equal(result.automation.status,'verified');assert.equal(result.identityVerification,'system-verified');assert.equal(f.users.has('old'),false);assert.equal(f.sent.length,1);
 await worker.flush();assert.equal(f.sent.length,1);
});
test('EID mismatch or missing original account data falls back to manual review without deleting a login',async t=>{
 const f=setup(t);originalAccount(f);const record=f.store.create(fields({issue:'verification-expired',eid:'999999'}));
 let deleted=false;const worker=createRecoveryWorker({...f,automaticCheck:createAutomaticRecoveryCheck(f),recreate:async()=>{deleted=true;},send:async()=> 'admin-mail',intervalMs:0});t.after(()=>worker.close());
 await worker.flush();const result=f.store.get(record.id);assert.equal(result.status,'pending');assert.equal(result.automation.status,'manual');assert.equal(deleted,false);assert.equal(f.users.has('old'),true);assert.equal(f.sent.length,0);
});
test('automatic verification is repeated before deleting and refuses an account verified during review',async t=>{
 const f=setup(t);originalAccount(f);const record=f.store.create(fields({issue:'verification-expired'})),check=createAutomaticRecoveryCheck(f);
 record.automation={status:'checking'};f.store.put(record);const plan=await check(record);const approved=f.store.autoApprove(record.id,plan);
 f.users.get('old').emailVerified=true;await assert.rejects(createExpiredAccountRebuilder({...f,verifyAutomatic:check})(approved),{status:409});assert.equal(f.users.has('old'),true);
});
test('approval requires identity verification, a response and a current revision; rejection is audited',t=>{
 const {store}=basic(t),record=store.create(fields({issue:'other'}));
 assert.throws(()=>store.decide(owner,record.id,approval(record,{identityVerified:false})),{status:400});
 assert.throws(()=>store.decide(owner,record.id,approval(record,{note:''})),{status:400});
 const rejected=store.decide(owner,record.id,{revision:1,action:'reject',note:'We could not confirm the employee identity.'});
 assert.equal(rejected.status,'rejected');assert.equal(rejected.approvals[0].action,'reject');assert.equal(rejected.history.at(-1).action,'reject');
 assert.throws(()=>store.decide(owner,record.id,approval(record)),{status:409});
});
test('new email remains pending until Firebase verifies the exact approved address; UID and employee records are retained',async t=>{
 const f=setup(t),record=f.store.create(fields()),profile=f.profiles.linked(owner);
 const change={employeeId:'employee',uid:'old',oldEmail:'employee@example.test',newEmail:'new@example.test',state:'awaiting-verification',actor:owner.email};
 f.store.decide(owner,record.id,approval(record),profile,change);
 const mails=[];const worker=createRecoveryWorker({...f,send:async(job,r)=>{mails.push({job,r});return 'mail';},intervalMs:0});t.after(()=>worker.close());
 await worker.flush();assert.equal(f.employees.get().employees.find(row=>row.id==='employee').loginId,'employee@example.test');assert.equal(f.store.get(record.id).status,'approved');
 f.users.get('old').email='new@example.test';f.users.get('old').emailVerified=false;await worker.flush();assert.equal(f.store.get(record.id).status,'approved');
 f.users.get('old').emailVerified=true;await worker.flush();
 assert.equal(f.store.get(record.id).status,'completed');assert.equal(f.employees.get().employees.find(row=>row.id==='employee').loginId,'new@example.test');
 assert.equal(f.db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get('old').employee_id,'employee');assert.deepEqual(f.revoked,['old']);
 assert.equal(f.users.size,1);assert(mails.some(m=>m.job.kind==='completed'));
});
test('failed notification remains queued for retry and never loses the approval case',async t=>{
 const {store,db}=basic(t);let time=Date.now(),failSend=true,sends=0;const record=store.create(fields({issue:'other'}));
 const worker=createRecoveryWorker({store,send:async()=>{sends++;if(failSend)throw Error('offline');return 'mail-id';},firebase:{},employees:{},passkeys:{},intervalMs:0,now:()=>time});t.after(()=>worker.close());
 await worker.flush();assert.equal(store.get(record.id).status,'pending');assert.equal(db.prepare('SELECT status FROM account_recovery_mail').get().status,'pending');
 await worker.flush();assert.equal(sends,1);time+=31000;failSend=false;await worker.flush();assert.equal(db.prepare('SELECT message_id FROM account_recovery_mail').get().message_id,'mail-id');
});
test('expired verification recreates only the login, retains employee data and sends exactly one encrypted Welcome Email',async t=>{
 const f=setup(t),record=f.store.create(fields({issue:'verification-expired'})),original=f.employees.get().employees.find(row=>row.id==='employee');
 const rebuild={employeeId:'employee',oldUid:'old',email:'employee@example.test',operationId:crypto.randomUUID(),actor:owner,state:'queued',oldDeleted:false};
 f.store.decide(owner,record.id,approval(record,{recreateConfirmed:true}),f.profiles.linked(owner),undefined,rebuild);
 const recreate=createExpiredAccountRebuilder(f);await recreate(f.store.get(record.id));
 assert.equal(f.users.has('old'),false);assert.equal(f.users.size,1);assert.equal(f.sent.length,1);assert.equal(f.sent[0].to,'employee@example.test');assert.equal(f.sent[0].verificationLink,'https://example.test/verify-welcome');
 const person=f.employees.get().employees.find(row=>row.id==='employee');for(const key of ['id','name','code','station','account','position'])assert.equal(person[key],original[key]);
 assert.equal(f.store.get(record.id).status,'completed');assert.equal([...f.users.values()][0].disabled,false);
 assert.equal(f.sent[0].password,undefined);assert.equal(f.sent[0].passwordSetupLink,'https://example.test/set-password');
 await recreate(f.store.get(record.id));assert.equal(f.sent.length,1);
});
test('verified or previously used accounts cannot be deleted by the expired-link workflow',async t=>{
 const f=setup(t),record=f.store.create(fields({issue:'verification-expired'}));
 record.rebuild={employeeId:'employee',oldUid:'old',email:'employee@example.test',operationId:crypto.randomUUID(),actor:owner,state:'queued',oldDeleted:false};f.store.put(record);
 f.users.get('old').emailVerified=true;await assert.rejects(createExpiredAccountRebuilder(f)(record),{status:409});assert.equal(f.users.has('old'),true);assert.equal(f.sent.length,0);
});
test('admin mail recipient and reply address are fixed correctly; email-change link goes only to the approved new email',async()=>{
 const raw=[],firebase={getUser:async()=>({email:'old@example.test'}),generateVerifyAndChangeEmailLink:async(oldEmail,newEmail)=>{assert.equal(oldEmail,'old@example.test');assert.equal(newEmail,'new@example.test');return 'https://example.test/secret';}};
 const send=createRecoveryMailer({firebase,getClient:()=>({sender:'sender@example.test',userId:'me',gmail:{users:{messages:{send:async body=>{raw.push(Buffer.from(body.requestBody.raw,'base64url').toString());return {data:{id:'sent'}};}}}}})});
 const record={id:crypto.randomUUID(),reference:'AR-TEST',fields:{name:'Test Employee',eid:'100001',station:'LAX',account:'MU',email:'contact@example.test',reason:'Cannot sign in',issue:'Other issue'},emailChange:{uid:'old',oldEmail:'old@example.test',newEmail:'new@example.test'}};
 await send({id:'request',kind:'submitted',attempts:1},record);assert.match(raw[0],/To: admin@has-station.com\r\nReply-To: contact@example.test/);
 await send({id:'verify',kind:'verification',attempts:1},record);assert.match(raw[1],/To: new@example.test/);assert(!raw[0].includes('secret'));
});
test('public HTTP accepts a request without login and rejects cross-site requests; private review requires the owner',async t=>{
 const f=setup(t),app=express();app.use(express.json());registerRecoveryPublic(app,{store:f.store,rateLimit,origin,flush:async()=>{}});
 registerRecoveryReview(app,{...f,authenticate:async req=>req.get('Authorization')==='Bearer owner'?owner:{uid:'other',email:'other@example.test'},readToken:()=>'',flush:async()=>{}});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const response=await fetch(base+'/login-support-api/request',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(fields({issue:'other'}))});assert.equal(response.status,200);assert.equal((await response.json()).saved,true);
 assert.equal((await fetch(base+'/login-support-api/request',{method:'POST',headers:{Origin:'https://other.test','Content-Type':'application/json'},body:JSON.stringify(fields())})).status,403);
 assert.equal((await fetch(base+'/account-recovery-api')).status,403);
 const listed=await fetch(base+'/account-recovery-api',{headers:{Authorization:'Bearer owner'}});assert.equal(listed.status,200);assert.equal((await listed.json()).requests.length,1);
});

test('manual email approval requires a fresh admin passkey and does not replace the email before verification',async t=>{
 const f=setup(t),app=express(),authTime=Math.floor(Date.now()/1000),actor={...owner,authTime,provider:'password'};app.use(express.json());
 const token='test-passkey-session',at=Date.now();
 f.passkeys.db.prepare('INSERT INTO passkey_sessions(id,uid,auth_time,kind,created,expires,last_activity,verified_at,factor) VALUES(?,?,?,?,?,?,?,?,?)').run(crypto.createHash('sha256').update(token).digest('hex'),owner.uid,authTime,'full',at,at+3600000,at,at,'passkey');
 registerRecoveryReview(app,{...f,authenticate:async()=>actor,readToken:req=>req.get('X-Test-Session')||'',flush:async()=>{}});
 const record=f.store.create(fields()),server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const call=body=>fetch('http://127.0.0.1:'+server.address().port+'/account-recovery-api/'+record.id+'/decision',{method:'POST',headers:{'Content-Type':'application/json','X-Test-Session':token},body:JSON.stringify(body)});
 let response=await call(approval(record,{identityVerified:false,employeeId:'employee',newEmail:'new@example.test'}));assert.equal(response.status,400);
 response=await call(approval(record,{employeeId:'employee',newEmail:'new@example.test'}));assert.equal(response.status,200);const result=await response.json();assert.equal(result.emailChange.state,'awaiting-verification');
 assert.equal(f.users.get('old').email,'employee@example.test');assert.equal(f.employees.get().employees.find(row=>row.id==='employee').loginId,'employee@example.test');
});

test('missing Welcome Email resends only to an existing unused account and retries do not send twice',async t=>{
 const f=setup(t),sent=[],app=express();app.use(express.json());registerWelcomeHelp(app,{...f,origin,rateLimit,send:async message=>sent.push(message)});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const call=email=>fetch('http://127.0.0.1:'+server.address().port+'/login-support-api/welcome',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email})});
 assert.equal((await call('missing@example.test')).status,404);
 assert.equal((await call('employee@example.test')).status,200);assert.equal(sent.length,1);assert.equal(sent[0].email,'employee@example.test');
 assert.equal((await call('employee@example.test')).status,200);assert.equal(sent.length,1);
});
for(const condition of ['passkey','audit'])test('missing Welcome Email refuses an account that is '+condition,async t=>{
 const f=setup(t),sent=[],app=express();app.use(express.json());
 if(condition==='verified')f.users.get('old').emailVerified=true;
 if(condition==='login')f.users.get('old').metadata={lastSignInTime:new Date().toISOString()};
 if(condition==='passkey')f.passkeys.db.prepare('INSERT INTO passkey_credentials(id,uid,public_key,counter,transports,name,created) VALUES(?,?,?,?,?,?,?)').run('key','old',Buffer.from('test'),0,'[]','Phone',Date.now());
 if(condition==='audit')f.passkeys.db.prepare('INSERT INTO passkey_audit(uid,action,actor,at) VALUES(?,?,?,?)').run('old','passkey_registered','old',Date.now());
 registerWelcomeHelp(app,{...f,origin,rateLimit,send:async message=>sent.push(message)});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const response=await fetch('http://127.0.0.1:'+server.address().port+'/login-support-api/welcome',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:'employee@example.test'})});
 assert.equal(response.status,409);assert.equal((await response.json()).code,'ACCOUNT_ALREADY_USED');assert.equal(sent.length,0);assert.equal(f.users.has('old'),true);
});

test('administrator sees email sync failure and can retry the exact request revision',async()=>{
 const {window,document}=parseHTML('<html><body><div id="uniform-content"></div></body></html>'),calls=[];
 const record={id:'request-1',reference:'AR-TEST',revision:5,status:'approved',fields:{name:'Test',email:'old@example.test',reason:'Cannot access email'},history:[],emailChange:{state:'awaiting-verification',verificationConfirmedAt:new Date().toISOString(),oldEmail:'old@example.test',newEmail:'new@example.test',sync:{status:'failed',error:'Resolve the account link',nextAttempt:Date.now()+30000}}};
 const context=vm.createContext({window,document,Event:window.Event,AbortSignal,location:{origin},firebase:{auth:()=>({currentUser:{getIdToken:async()=> 'token'}})},fetch:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>record};}});
 vm.runInContext(fs.readFileSync(new URL('../migration-runtime/has/public/account-recovery-request.js',import.meta.url),'utf8'),context);
 const event=new window.Event('open-report-request');event.detail={kind:'account-recovery',id:record.id};window.dispatchEvent(event);
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(document.querySelector('.recovery-review-status').textContent,/needs attention/);
 assert.match(document.querySelector('.info-note').textContent,/Resolve the account link/);
 assert.equal(document.querySelector('[data-resend]'),null);
 document.querySelector('[data-retry-email-sync]').click();await new Promise(resolve=>setImmediate(resolve));
 const call=calls.find(c=>c.options.method==='POST');assert(call.url.endsWith('/request-1/retry-email-sync'));assert.equal(JSON.parse(call.options.body).revision,5);
});

test('failed recreation can be closed after login deletion without losing failure history or retrying',async t=>{
 const {store}=basic(t);let record=store.create(fields({issue:'passkey-rebuild'}));
 record.status='approved';record.rebuild={state:'failed',oldDeleted:true,error:'database is locked',operationId:'failed-operation'};store.put(record);
 assert.equal(store.read(owner,record.id).canClose,true);
 const closed=store.close(owner,record.id,{revision:record.revision,note:'Closed for separate account handling; login remains unavailable.'});
 assert.equal(closed.status,'completed');assert.equal(closed.canRetryRebuild,false);assert.equal(closed.canReview,false);assert.equal(closed.rebuild.error,'database is locked');assert.equal(closed.rebuild.oldDeleted,true);
 let recreations=0;const worker=createRecoveryWorker({store,send:async()=> 'sent',firebase:{},employees:{},passkeys:{},recreate:async()=>{recreations++;},intervalMs:0});t.after(()=>worker.close());await worker.flush();assert.equal(recreations,0);
 const reopened=store.reopen(owner,record.id,{revision:closed.revision});assert.equal(reopened.canRetryRebuild,true);assert.equal(reopened.rebuild.error,'database is locked');
});

test('failed approved recreation renders a separate Close case button and submits the closure note',async()=>{
 const {window,document}=parseHTML('<html><body><div id="uniform-content"></div></body></html>'),calls=[];
 const record={id:'request-failed',reference:'AR-3B60FB01',revision:5,status:'approved',canClose:true,canRetryRebuild:true,fields:{issueKey:'passkey-rebuild',name:'Daniel Sibrian',email:'employee@example.test',reason:'Recovery failed'},history:[],rebuild:{state:'failed',oldDeleted:true,error:'database is locked'}};
 const context=vm.createContext({window,document,Event:window.Event,AbortSignal,location:{origin},firebase:{auth:()=>({currentUser:{getIdToken:async()=> 'token'}})},fetch:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>record};}});
 vm.runInContext(fs.readFileSync(new URL('../migration-runtime/has/public/account-recovery-request.js',import.meta.url),'utf8'),context);
 const event=new window.Event('open-report-request');event.detail={kind:'account-recovery',id:record.id};window.dispatchEvent(event);await new Promise(resolve=>setImmediate(resolve));
 assert(document.querySelector('[data-close]'));assert.equal(document.querySelector('.recovery-review-form'),null);
 document.querySelector('[data-close]').click();assert.equal(calls.filter(c=>c.options.method==='POST').length,0);
 document.querySelector('[name=closureNote]').value='Closed for separate account handling.';document.querySelector('[data-close]').click();await new Promise(resolve=>setImmediate(resolve));
 const call=calls.find(c=>c.options.method==='POST');assert(call.url.endsWith('/request-failed/close'));assert.equal(JSON.parse(call.options.body).note,'Closed for separate account handling.');assert.equal(JSON.parse(call.options.body).revision,5);
});
