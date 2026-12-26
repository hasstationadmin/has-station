import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url);
const model=require('../migration-runtime/has/public/organization-model.js');
const {createEmployeeStore}=require('../migration-runtime/has/server/employees.js');
const {registerOrganization}=require('../migration-runtime/has/server/employeeOrganization.js');
const person=(id,position,account,extra={})=>({id,name:id,position,station:'LAX',account,...extra});
const AA={station:'LAX',account:'AA'};
const seed=()=>[person('gm','General Manager','',{stationOnly:true,workspaceStations:['LAX']}),
 person('bm','Business Manager','BB',{additionalAccounts:[AA],reportsTo:'gm'}),
 person('other','Business Manager','CC',{reportsTo:'gm'}),
 person('sup','Supervisor','AA'),person('agent','Agent','AA')];
const line=(id,manager,rows)=>model.validateLine(rows.find(row=>row.id===id),manager,rows);

test('A manager leading an account as their 2nd account can be chosen and kept',()=>{
 const rows=seed();assert.equal(line('sup','bm',rows),'bm');
 const saved=model.applyDefaultReporting(rows.map(row=>row.id==='sup'?{...row,reportsTo:'bm'}:row));
 assert.equal(saved.find(row=>row.id==='sup').reportsTo,'bm');
 assert(model.descendants('gm',saved).has('agent'));
 // Removing the 2nd account ends the line.
 const removed=model.applyDefaultReporting(saved.map(row=>row.id==='bm'?{...row,additionalAccounts:[]}:row));
 assert.equal(removed.find(row=>row.id==='sup').reportsTo,'');
});
test('Other accounts, reporting order and cycles are still refused',()=>{
 const rows=seed();
 assert.throws(()=>line('sup','other',rows));
 assert.throws(()=>line('agent','bm',rows));
 assert.throws(()=>line('sup','bm',[...rows,person('dm','Duty Manager','AA')]));
 assert.throws(()=>line('sup','bm',rows.map(row=>row.id==='bm'?{...row,reportsTo:'sup'}:row)));
 assert.throws(()=>line('sup','bm',rows.map(row=>row.id==='bm'?{...row,accountDisabled:true}:row)));
});
test('Without a saved choice, default lines do not change',()=>{
 assert.equal(model.applyDefaultReporting(seed()).find(row=>row.id==='sup').reportsTo,'');
});
test('The save API stores the line and it survives a reload',async t=>{
 const db=new Database(':memory:');t.after(()=>db.close());
 const store=createEmployeeStore(db,{seed:seed().map(row=>row.id==='gm'?{...row,account:'BB',stationOnly:false,workspaceStations:undefined}:row).map(row=>({attach:false,detach:false,spotter:false,...row})),importCatalog:false}),access={mode:'admin',employeeId:'gm',isServerOwner:true};
 const app=express();app.use(express.json());app.use((req,res,next)=>{req.employeeAdmin={uid:'u',email:'lake@mu.com'};req.employeeAccess=access;next();});
 registerOrganization(app,{store,accessFor:()=>access,scopedView:data=>data,onChange(){},firebaseDirectory:{}});
 db.prepare('INSERT OR REPLACE INTO employee_organization_nodes VALUES(?,0,0,1)').run('sup');
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const url='http://127.0.0.1:'+server.address().port+'/employee-admin-api/organization',post=changes=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'sup',revision:store.get().revision,changes})});
 const response=await post({reportsTo:'bm'});assert.equal(response.status,200,await response.clone().text());
 const read=async()=>(await (await fetch(url)).json()).employees;
 assert.equal((await read()).find(row=>row.id==='sup').reportsTo,'bm');
 assert.equal(model.forWorkspace(await read(),AA).find(row=>row.id==='sup').reportsTo,'bm');
 assert.equal((await post({nickname:'S'})).status,200);assert.equal((await read()).find(row=>row.id==='sup').reportsTo,'bm');
 assert.equal((await post({reportsTo:'other'})).status,400);
});
