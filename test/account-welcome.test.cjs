const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path');
const {createRequire}=require('node:module');const root=process.env.WELCOME_TEST_ROOT||path.resolve(__dirname,'..'),load=createRequire(root+'/package.json'),base=root+'/migration-runtime/has/server';
const Database=load('better-sqlite3'),express=load('express');
async function fixture(t,extra=[]){
 const db=new Database(':memory:');t.after(()=>db.close());let clock=Date.parse('2026-11-23T22:00:00Z');
 const people=[['owner','Lake','lake@mu.com'],['requester','Requester','requester@example.test'],['viewer','Other reviewer','other@example.test']].map(([id,name,loginId])=>({id,name,loginId,position:'Business Manager',station:'LAX',account:'OPS',attach:false,detach:false,spotter:false})).concat(extra);
 const store=require(base+'/employees').createEmployeeStore(db,{seed:people,importCatalog:false}),users=new Map(),sent=[],hooks={};
 const directory={list:async()=>[...users.values()],get:async uid=>users.get(uid)||null,getByEmail:async email=>[...users.values()].find(u=>u.email===email)||null,create:async u=>{if(hooks.create)hooks.create();const result={...u,providers:['password']};users.set(u.uid,result);return result;},setDisabled:async(uid,disabled)=>{if(hooks.activate)throw Error('Unavailable');users.get(uid).disabled=disabled;},remove:async uid=>{if(hooks.remove)throw Error('Removal unavailable');users.delete(uid);},passwordResetLink:async()=> 'https://example.test/set-password',verificationLink:async(email,settings)=>{hooks.verificationContinue=settings.url;return 'https://has-station.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=test&email='+encodeURIComponent(email);}};
 const welcome=require(base+'/accountWelcome').createAccountWelcome({db,directory,key:Buffer.alloc(32,7),failureGetClient:()=>({gmail:{users:{messages:{list:async()=>({data:{}}),get:async()=>({data:{payload:{headers:[{name:'Message-ID',value:'<test@mail.gmail.com>'}]}}}),send:async()=>({data:{id:'bm-notice'}})}}},userId:'me'}),intervalMs:0,now:()=>clock,send:async message=>{assert.equal(users.get(message.operationId)?.disabled??[...users.values()].find(u=>u.email===message.to)?.disabled,true);if(hooks.send)throw Error('Unavailable');sent.push(message);return 'gmail-'+sent.length;}});t.after(()=>welcome.close());
 const profiles={linked:u=>store.get().employees.find(p=>p.id===u.uid)},owner={uid:'owner',email:'lake@mu.com'},requester={uid:'requester',email:'requester@example.test'};
 const app=express();app.use(express.json());require(base+'/employees').registerEmployees(app,{store,profiles,accountWelcome:welcome,firebaseDirectory:directory,authenticate:async req=>req.get('Authorization')==='Bearer viewer'?{uid:'viewer',email:'other@example.test'}:owner});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const requestStore=require(base+'/newAccessRequests').createNewAccessStore({employees:store,profiles,accountWelcome:welcome,now:()=>new Date(clock)});
 let r=requestStore.create(requester,{requestId:crypto.randomUUID(),fields:{name:'New Employee',eid:'123456',email:'new.employee@example.test',station:'LAX',account:'OPS',position:'Agent'}});
 r=requestStore.decide(owner,r.id,{revision:r.revision,action:'review-profile'});
 const body={operationId:r.id,requestId:r.id,revision:store.get().revision,email:r.fields.email,name:r.fields.name,password:'Welcome-test-123!',station:'LAX',account:'OPS',position:'Agent',reportsTo:''};
 const create=(changes={})=>fetch('http://127.0.0.1:'+server.address().port+'/employee-admin-api/pending/create',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify({...body,...changes})});
 return {db,store,requestStore,owner,requester,r,body,welcome,users,sent,hooks,create,advance:ms=>clock+=ms};
}
test('creation sends verification and password setup links once; approval never exposes temporary passwords',async t=>{
 const f=await fixture(t);let res=await f.create();assert.equal(res.status,200,await res.text());assert.equal(f.sent.length,1);assert.equal(f.sent[0].password,undefined);assert.equal(f.sent[0].passwordSetupLink,'https://example.test/set-password');assert.match(f.sent[0].verificationLink,/mode=verifyEmail/);assert.equal(f.hooks.verificationContinue,'https://has-station.com/verify-email.html');assert.equal(new URLSearchParams(new URL(f.sent[0].verificationEntryLink).hash.slice(1)).get('setup'),f.sent[0].passwordSetupLink);assert.equal(f.sent[0].to,f.body.email);
 res=await f.create({password:'Changed-retry-123!'});assert.equal(res.status,200);assert.equal(f.sent.length,1);
 const r=f.requestStore.decide(f.owner,f.r.id,{revision:f.r.revision,action:'approve',note:'Approved'});assert.equal(r.status,'completed');assert.equal(r.canComplete,false);assert.equal(r.autoCompleted,true);assert.equal(r.welcomeEmail.status,'sent');assert.equal(r.welcomeEmail.defaultPassword,undefined);assert.match(r.history.at(-1).note,/Welcome email sent/);assert(!r.history.at(-1).note.includes(f.body.password));
 assert.equal(f.requestStore.read(f.requester,r.id).welcomeEmail.defaultPassword,undefined);
 const raw=f.requestStore.get(r.id);raw.history.push({action:'transfer',employeeId:'owner',targetId:'viewer',at:new Date().toISOString()});f.db.prepare('UPDATE new_access_requests SET data=? WHERE id=?').run(JSON.stringify(raw),r.id);
 const other=f.requestStore.read({uid:'viewer',email:'other@example.test'},r.id);assert.equal(other.welcomeEmail.defaultPassword,undefined);assert(!JSON.stringify(other).includes(f.body.password));
 for(const table of ['new_access_requests','employee_account_creation','employee_pending_audit','account_welcome_mail'])assert(!JSON.stringify(f.db.prepare('SELECT * FROM '+table).all()).includes(f.body.password),table);
 assert(r.canRecall);const recalled=f.requestStore.recall(f.owner,r.id,{revision:r.revision});assert.equal(recalled.status,'pending');assert.equal(recalled.completedAt,undefined);
});
test('send failure removes Firebase and newly created employee, returns failure and does not replay',async t=>{
 const f=await fixture(t);f.hooks.send=true;assert.equal((await f.create()).status,502);
 assert.equal(f.users.size,0);assert(!f.store.get().employees.some(p=>p.loginId===f.body.email));
 assert.equal(f.welcome.summary(f.r.id).status,'failed');assert.equal(f.welcome.summary(f.r.id,{includePassword:true}).defaultPassword,undefined);
 assert.equal(f.db.prepare('SELECT count(*) n FROM employee_accounts').get().n,0);
 assert.equal((await f.create()).status,409);await f.welcome.flush();assert.equal(f.sent.length,0);
});
test('activation failure after successful send keeps disabled login, retries activation without sending twice',async t=>{
 const f=await fixture(t);f.hooks.activate=true;assert.equal((await f.create()).status,503);assert.equal(f.sent.length,1);
 assert([...f.users.values()][0].disabled);f.hooks.activate=false;
 assert.equal((await f.create({password:'Different-retry-123!'})).status,200);assert.equal(f.sent.length,1);assert(![...f.users.values()][0].disabled);
});
test('permanent bounce removes unused created identity, delays retain it, and used identities are protected',async t=>{
 const f=await fixture(t);assert.equal((await f.create()).status,200);const op=f.body.operationId;
 f.db.prepare('INSERT INTO account_welcome_failure VALUES(?,?,?)').run(op,'delayed','4.2.2');await f.welcome.flush();assert.equal(f.users.size,1);
 f.db.prepare('INSERT INTO account_welcome_failure VALUES(?,?,?)').run(op,'failed','5.1.1');await f.welcome.flush();assert.equal(f.users.size,0);assert.equal(f.welcome.status(op).status,'failed');
});
test('permanent bounce never removes an account already used',async t=>{
 const f=await fixture(t);assert.equal((await f.create()).status,200);[...f.users.values()][0].lastSignInTime='2026-11-25';
 f.db.prepare('INSERT INTO account_welcome_failure VALUES(?,?,?)').run(f.body.operationId,'failed','5.1.1');await f.welcome.flush();assert.equal(f.users.size,1);
 assert.equal(f.db.prepare('SELECT status FROM account_welcome_rollback').get().status,'protected');
});

test('existing awaiting-completion requests finish automatically without inventing sent-email or password information',async t=>{
 const f=await fixture(t),r=f.requestStore.get(f.r.id);r.status='approved';r.approvedAt=new Date().toISOString();f.db.prepare('UPDATE new_access_requests SET data=? WHERE id=?').run(JSON.stringify(r),r.id);
 assert.equal(f.requestStore.autoComplete(),1);const result=f.requestStore.read(f.requester,r.id);assert.equal(result.status,'completed');assert.equal(result.canComplete,false);assert.equal(result.welcomeEmail,undefined);assert(!JSON.stringify(result).includes('Welcome email sent'));
});

test('if failed assignment removed the login, retry emails the password actually used by the replacement login',async t=>{
 const f=await fixture(t);f.hooks.create=()=>{const data=f.store.get();f.store.save({revision:data.revision,employees:data.employees},{email:'lake@mu.com'});};
 assert.equal((await f.create()).status,409);assert.equal(f.users.size,0);assert.equal(f.sent.length,0);
 f.hooks.create=null;const password='Replacement-password-123!';assert.equal((await f.create({revision:f.store.get().revision,password})).status,200);assert.equal(f.sent[0].password,undefined);
});

test('failed welcome preserves a pre-existing employee profile and removes only its new login',async t=>{
 const f=await fixture(t);const data=f.store.get();const prior={id:'pre-existing',name:'Existing Employee',position:'Agent',station:'LAX',account:'OPS',email:f.body.email,loginId:'',username:'',attach:false,detach:false,spotter:false};f.store.save({revision:data.revision,employees:[...data.employees,prior]},f.owner);f.hooks.send=true;
 assert.equal((await f.create({employeeId:prior.id,revision:f.store.get().revision})).status,502);
 const kept=f.store.get().employees.find(p=>p.id===prior.id);assert(kept);assert.equal(kept.loginId,'');assert.equal(kept.email,prior.email);assert.equal(f.users.size,0);
});
test('Firebase removal failure keeps cleanup pending, disables login and finishes on retry',async t=>{
 const f=await fixture(t);await f.create();f.hooks.remove=true;
 f.db.prepare('INSERT INTO account_welcome_failure VALUES(?,?,?)').run(f.body.operationId,'failed','5.1.1');
 await f.welcome.flush();assert.equal(f.users.size,1);assert([...f.users.values()][0].disabled);assert.equal(f.db.prepare('SELECT status FROM account_welcome_rollback').get().status,'pending');
 f.hooks.remove=false;await f.welcome.flush();assert.equal(f.users.size,0);assert.equal(f.db.prepare('SELECT status FROM account_welcome_rollback').get().status,'removed');
});
test('a team whose member belongs to the account as an additional account can be chosen in Processing',async t=>{
 const f=await fixture(t,[{id:'sup',name:'Shared Supervisor',loginId:'sup@example.test',position:'Supervisor',station:'LAX',account:'MU',additionalAccounts:[{station:'LAX',account:'OPS'}],attach:false,detach:false,spotter:false}]);
 const res=await f.create({revision:f.store.get().revision,reportsTo:'team:LAX:OPS:Supervisor'});assert.equal(res.status,200,await res.text());
});
