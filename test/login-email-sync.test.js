import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url);
const {createEmployeeStore}=require('../migration-runtime/has/server/employees');
const {registerOrganization}=require('../migration-runtime/has/server/employeeOrganization');
async function setup(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 const seed=[{id:'owner',name:'Owner',position:'General Manager',loginId:'lake@mu.com'},{id:'person',name:'Employee',position:'Agent',loginId:'old@example.com',username:'old@example.com',email:'contact@example.com',reportsTo:'owner'}].map(row=>({station:'LAX',account:'MU',attach:false,detach:false,spotter:false,...row}));
 const store=createEmployeeStore(db,{seed,importCatalog:false});
 db.exec("CREATE TABLE employee_accounts(uid TEXT PRIMARY KEY,employee_id TEXT,provider TEXT,created_at TEXT); INSERT INTO employee_accounts VALUES('person-uid','person','password','now')");
 const remote={uid:'person-uid',email:'old@example.com',providers:['password'],emailVerified:true},calls=[];
 const state={actor:'lake@mu.com',duplicate:false,fail:false,race:false,reads:0};
 const directory={async getByEmail(email){state.reads++;if(email===remote.email)return {...remote};return state.duplicate?{uid:'other',email,providers:['password']}:null;},async get(){return {...remote};},async setEmail(uid,email){calls.push({uid,email});if(state.fail)throw Object.assign(Error('Unavailable'),{code:'auth/internal-error'});remote.email=email;if(state.race&&email==='new@example.com'){const data=store.get();data.employees[1].nickname='Concurrent edit';store.save(data,{email:'lake@mu.com'});}}};
 const access={mode:'admin',employeeId:'owner',isServerOwner:true};
 const app=express();app.use(express.json());app.use((req,res,next)=>{req.employeeAdmin={uid:'owner-uid',email:state.actor};req.employeeAccess=access;next();});
 registerOrganization(app,{store,accessFor:()=>access,scopedView:data=>data,onChange(){},firebaseDirectory:directory});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const post=async(changes,revision=store.get().revision,id='person')=>{const response=await fetch('http://127.0.0.1:'+server.address().port+'/employee-admin-api/organization',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,revision,changes})});return {status:response.status,body:await response.json()};};
 return {db,store,remote,calls,state,post};
}
test('HR login email save updates the existing Firebase UID and local sign-in together',async t=>{
 const x=await setup(t);const result=await x.post({username:'New@Example.com',nickname:'New nickname'});
 assert.equal(result.status,200,JSON.stringify(result.body));
 const row=x.store.get().employees.find(row=>row.id==='person');
 assert.equal(row.loginId,'new@example.com');assert.equal(row.username,'new@example.com');assert.equal(row.email,'contact@example.com');assert.equal(row.nickname,'New nickname');
 assert.equal(x.remote.email,'new@example.com');assert.equal(x.remote.emailVerified,true);
 assert.deepEqual(x.calls,[{uid:'person-uid',email:'new@example.com'}]);
 assert.equal(x.db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get('person-uid').employee_id,'person');
 assert.equal(x.db.prepare('SELECT count(*) AS n FROM employee_login_email_audit').get().n,1);
 assert.equal(x.db.prepare('SELECT count(*) AS n FROM employee_login_email_pending').get().n,0);
});
test('rejects invalid emails, unauthorized changes and invalid profiles before calling Firebase',async t=>{
 const x=await setup(t);
 for(const username of ['kelvenguo','','bad@@example.com'])assert.equal((await x.post({username})).status,400);
 assert.equal((await x.post({username:'new@example.com',name:''})).status,400);
 x.state.actor='tamsun10@gmail.com';assert.equal((await x.post({username:'new@example.com'})).status,403);
 assert.equal(x.state.reads,0);assert.deepEqual(x.calls,[]);
});
test('rejects duplicate Firebase email without changing the local profile',async t=>{
 const x=await setup(t);x.state.duplicate=true;const revision=x.store.get().revision;
 assert.equal((await x.post({username:'new@example.com'})).status,409);
 assert.equal(x.store.get().revision,revision);assert.deepEqual(x.calls,[]);
});
test('Firebase failure leaves profile unchanged and clears recovery entry when old email is confirmed',async t=>{
 const x=await setup(t);x.state.fail=true;const revision=x.store.get().revision;
 assert.equal((await x.post({username:'new@example.com'})).status,502);
 assert.equal(x.store.get().revision,revision);assert.equal(x.remote.email,'old@example.com');
 assert.equal(x.db.prepare('SELECT count(*) AS n FROM employee_login_email_pending').get().n,0);
});
test('a concurrent local save restores the Firebase email and preserves the concurrent edit',async t=>{
 const x=await setup(t);x.state.race=true;
 assert.equal((await x.post({username:'new@example.com'})).status,409);
 assert.equal(x.remote.email,'old@example.com');
 const row=x.store.get().employees.find(row=>row.id==='person');assert.equal(row.loginId,'old@example.com');assert.equal(row.nickname,'Concurrent edit');
 assert.deepEqual(x.calls.map(call=>call.email),['new@example.com','old@example.com']);
});
test('unchanged login email and normal profile edits never contact Firebase',async t=>{
 const x=await setup(t);assert.equal((await x.post({username:'old@example.com',nickname:'Changed'})).status,200);assert.equal((await x.post({nickname:'Again'})).status,200);assert.equal(x.state.reads,0);assert.deepEqual(x.calls,[]);
});
test('rejects a Firebase UID linked to another employee',async t=>{
 const x=await setup(t);x.db.prepare('UPDATE employee_accounts SET employee_id=?').run('someone-else');
 assert.equal((await x.post({username:'new@example.com'})).status,409);assert.deepEqual(x.calls,[]);
});
test('a failed rollback retains a recovery record and blocks further email changes',async t=>{
 const x=await setup(t);x.state.race=true;
 // The new address is committed remotely, then a competing local save wins;
 // the subsequent remote rollback fails.
 const original=x.remote;
 Object.defineProperty(original,'email',{configurable:true,get(){return this.current||'old@example.com';},set(value){if(value==='old@example.com')throw Error('Rollback unavailable');this.current=value;}});
 assert.equal((await x.post({username:'new@example.com'})).status,502);
 assert.equal(x.db.prepare('SELECT count(*) AS n FROM employee_login_email_pending').get().n,1);
 assert.equal((await x.post({username:'another@example.com'})).status,409);
 assert.equal(x.calls.length,2);
});
test('owner identities and another employee login email remain protected',async t=>{
 const x=await setup(t);
 assert.equal((await x.post({username:'new@example.com'},x.store.get().revision,'owner')).status,403);
 assert.equal((await x.post({username:'lake@mu.com'})).status,403);
 const data=x.store.get();data.employees.push({...data.employees[1],id:'other',name:'Other',loginId:'used@example.com',username:'used@example.com'});x.store.save(data,{email:'lake@mu.com'});
 assert.equal((await x.post({username:'used@example.com'})).status,400);
 assert.equal(x.state.reads,0);
});
test('changing the login email while moving Main account retains the updated credentials',async t=>{
 const x=await setup(t);x.db.prepare('INSERT INTO employee_account_groups VALUES(?,?)').run('LAX','SQ');
 const response=await x.post({username:'new@example.com',station:'LAX',account:'SQ',workspaceStations:['LAX'],additionalAccounts:[]});
 assert.equal(response.status,200,JSON.stringify(response.body));
 const row=x.store.get().employees.find(row=>row.id==='person');assert.equal(row.account,'SQ');assert.equal(row.loginId,'new@example.com');assert.equal(x.remote.email,'new@example.com');
});
test('an existing website alias must still synchronize when the Firebase login email is different',async t=>{
 const x=await setup(t),data=x.store.get();data.employees.find(row=>row.id==='person').username='new@example.com';x.store.save(data,{email:'lake@mu.com'});
 const result=await x.post({username:'new@example.com'});
 assert.equal(result.status,200,JSON.stringify(result.body));
 assert.equal(x.remote.email,'new@example.com');assert.equal(x.store.get().employees.find(row=>row.id==='person').loginId,'new@example.com');assert.equal(x.calls.length,1);
});
