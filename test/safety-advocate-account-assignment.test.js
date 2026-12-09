import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Database from 'better-sqlite3';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),root='../migration-runtime/has/';
const {createEmployeeStore,registerEmployees}=require(root+'server/employees'),{registerEmployeeDirectory}=require(root+'server/employeeDirectory');
const sfoAm={station:'SFO',account:'AM'},sfoMu={station:'SFO',account:'MU'},sfoCi={station:'SFO',account:'CI'},laxQr={station:'LAX',account:'QR'},laxMu={station:'LAX',account:'MU'};
const person=(id,position,scope,extra={})=>({id,name:'Example '+id,loginId:id+'@example.test',position,...scope,attach:false,detach:false,spotter:false,...extra});

test('Safety Advocate assigns account slots only for employees whose Main account is in their station',async t=>{
 const db=new Database(':memory:');t.after(()=>db.close());
 const store=createEmployeeStore(db,{importCatalog:false,seed:[
  person('safety','Safety Advocate',{station:'SFO',account:''},{stationOnly:true,additionalAccounts:[]}),
  person('agent','Agent',sfoAm),
  person('mixed','Agent',sfoAm,{additionalAccounts:[laxQr]}),
  person('visitor','Agent',laxQr,{additionalAccounts:[sfoAm]}),
  person('other','Agent',laxMu),
  person('peer','Safety Advocate',{station:'SFO',account:''},{stationOnly:true,additionalAccounts:[]}),
 ]});
 for(const scope of [sfoAm,sfoMu,sfoCi,laxQr,laxMu])db.prepare('INSERT OR IGNORE INTO employee_account_groups VALUES(?,?)').run(scope.station,scope.account);
 const profiles={linked:user=>store.get().employees.find(row=>row.id===user.uid)},authenticate=async req=>{const uid=req.get('Authorization')?.slice(7),row=profiles.linked({uid});if(!row)throw Error('Sign in');return {uid,email:row.loginId};};
 const app=express();app.use(express.json());registerEmployeeDirectory(app,{employees:store,profiles,authenticate});registerEmployees(app,{store,profiles,authenticate,firebaseDirectory:{}});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const call=(path,body)=>fetch('http://127.0.0.1:'+server.address().port+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer safety','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const detail=async id=>{const r=await call('/employee-api/people/'+id);assert.equal(r.status,200,id);return r.json();};
 const save=async(id,accounts)=>{const d=await detail(id);return call('/employee-api/people/'+id+'/accounts',{revision:d.revision,accounts,stations:d.assignment.stations});};
 const row=id=>store.get().employees.find(r=>r.id===id);

 let info=await detail('agent');
 assert.deepEqual(info.assignment.available.map(s=>s.station+'/'+s.account).sort(),['SFO/AM','SFO/CI','SFO/MU']);
 assert.equal(info.assignment.canChangeMain,true);assert.equal(info.assignment.canChangeStations,false);assert.equal(info.employee.canEdit,false);

 let r=await save('agent',[sfoAm,sfoMu]);assert.equal(r.status,200,await r.clone().text());
 assert.deepEqual(row('agent').additionalAccounts.map(s=>s.account),['MU']);
 r=await save('agent',[sfoCi,sfoAm]);assert.equal(r.status,200,await r.clone().text());
 assert.equal(row('agent').account,'CI');assert.deepEqual(row('agent').additionalAccounts.map(s=>s.station+'/'+s.account),['SFO/AM']);

 // Accounts outside the station cannot be added.
 assert.equal((await save('agent',[sfoCi,laxMu])).status,403);

 // An account in another station is hidden from the Safety Advocate and kept when saving.
 info=await detail('mixed');assert.deepEqual(info.employee.additionalAccounts,[]);
 r=await save('mixed',[sfoAm,sfoMu]);assert.equal(r.status,200,await r.clone().text());
 assert.deepEqual(row('mixed').additionalAccounts.map(s=>s.station+'/'+s.account),['SFO/MU','LAX/QR']);
 assert.equal((await save('mixed',[sfoAm,sfoMu,sfoCi])).status,400);

 // Main account in another station, other Safety Advocates and themself: no assignment.
 for(const id of ['visitor','peer','safety']){info=await detail(id);assert.deepEqual(info.assignment.available,[],id);assert.equal((await save(id,[sfoAm])).status,403,id);}
 assert.equal((await call('/employee-api/people/other')).status,404);
 assert.equal(row('visitor').account,'QR');
});
