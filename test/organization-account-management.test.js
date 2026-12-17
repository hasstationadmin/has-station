import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url);
const {createEmployeeStore,registerEmployees}=require('../migration-runtime/has/server/employees');
test('Organization grants only owners account management and preserves account mutation safeguards',async t=>{
 const db=new Database(':memory:');t.after(()=>db.close());
 const scope={station:'LAX',account:'MU'},store=createEmployeeStore(db,{importCatalog:false,seed:[
 {id:'owner',name:'Owner',loginId:'lake@mu.com',position:'Business Manager',...scope},
 {id:'agent',name:'Agent',loginId:'agent@example.test',position:'Agent',...scope},
 {id:'manager',name:'Manager',loginId:'manager@example.test',position:'Business Manager',...scope}
 ].map(row=>({attach:false,detach:false,spotter:false,...row}))});
 const people=()=>store.get().employees,profiles={linked:user=>people().find(row=>row.id===user.uid)},authenticate=async req=>{const row=people().find(row=>row.id===req.get('X-Test-User'));if(!row)throw Error('Sign in required');return {uid:row.id,email:row.loginId};};
 const app=express();app.use(express.json());registerEmployees(app,{store,profiles,authenticate,firebaseDirectory:{}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));});
 const request=async(user,path,body)=>{const response=await fetch('http://127.0.0.1:'+server.address().port+path,{method:body?'POST':'GET',headers:{'X-Test-User':user,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,data:await response.json()};};
 let view=await request('owner','/organization-api');assert.equal(view.status,200);assert.equal(view.data.access.canManageAccounts,true);assert.equal(view.data.access.mode,'organization-viewer');assert.equal(view.data.access.readOnly,true);assert.deepEqual(view.data.access.editableEmployeeIds,[]);
 for(const user of ['agent','manager']){const other=await request(user,'/organization-api');assert.equal(other.status,200);assert.equal(other.data.access.canManageAccounts,false);assert.equal(other.data.access.readOnly,true);assert.equal((await request(user,'/employee-admin-api/accounts',{station:'SFO',account:'ZZ',revision:store.get().revision})).status,403);}
 assert.equal((await request('owner','/employee-admin-api/accounts',{station:'SFO',account:'ZZ',revision:0})).status,409);
 assert.equal((await request('owner','/employee-admin-api/accounts',{station:'SFO',account:'ZZ',revision:store.get().revision})).status,200);
 view=await request('owner','/organization-api');assert(view.data.accounts.some(row=>row.station==='SFO'&&row.account==='ZZ'));
 assert.equal((await request('owner','/employee-admin-api/accounts/delete',{...scope,revision:view.data.revision})).status,409);
 assert.equal((await request('owner','/employee-admin-api/accounts/delete',{station:'SFO',account:'ZZ',revision:view.data.revision})).status,200);
 view=await request('owner','/organization-api');assert(!view.data.accounts.some(row=>row.station==='SFO'&&row.account==='ZZ'));
});
test('Deleting an account removes it from 2nd/3rd account slots but keeps Main account members safe',t=>{
 const db=new Database(':memory:');t.after(()=>db.close());
 const store=createEmployeeStore(db,{importCatalog:false,seed:[
 {id:'head',name:'Head',position:'Senior Supervisor',station:'LAX',account:'3U',additionalAccounts:[{station:'LAX',account:'OZ'},{station:'LAX',account:'KE'}],membershipReporting:[{station:'LAX',account:'OZ',reportsTo:''}]},
 {id:'oz',name:'Oz Main',position:'Agent',station:'LAX',account:'OZ'}
 ].map(row=>({attach:false,detach:false,spotter:false,...row}))});
 const user={email:'owner@example.test'};
 assert.throws(()=>store.changeAccount({station:'LAX',account:'OZ',revision:store.get().revision},user,true),/Oz Main/);
 const all=store.getAll();all.employees=all.employees.filter(row=>row.id!=='oz');store.save({...all},user);
 store.changeAccount({station:'LAX',account:'OZ',revision:store.get().revision},user,true);
 const head=store.get().employees.find(row=>row.id==='head');
 assert.deepEqual(head.additionalAccounts.map(a=>a.account),['KE']);assert.deepEqual(head.membershipReporting||[],[]);
 assert(!store.get().accounts.some(a=>a.account==='OZ'));
});
