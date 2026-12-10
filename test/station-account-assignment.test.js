import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url);
const {createEmployeeStore}=require('../migration-runtime/has/server/employees');
const {registerOrganization}=require('../migration-runtime/has/server/employeeOrganization');
const scopes=require('../migration-runtime/has/server/roleAccountAccess');
const permissions=require('../migration-runtime/has/public/employee-permissions');
const workspace=require('../migration-runtime/has/server/workspaceScope');

test('station assignments save atomically, scope both manager roles, and reject forged accounts and stale writes',async t=>{
 const db=new Database(':memory:');t.after(()=>db.close());
 const store=createEmployeeStore(db,{importCatalog:false,seed:[{id:'manager',name:'Station manager',position:'General Manager',station:'LAX',account:'MU',attach:false,detach:false,spotter:false}]});
 for(const [station,account] of [['LAX','CZ'],['SFO','CZ'],['JFK','LH']])db.prepare('INSERT OR IGNORE INTO employee_account_groups VALUES(?,?)').run(station,account);
 let access={mode:'admin',employeeId:'owner',isServerOwner:true};
 const app=express();app.use(express.json());app.use((req,res,next)=>{req.employeeAdmin={uid:'owner',email:'lake@mu.com'};req.employeeAccess=access;next();});/* saving another employee's accounts needs Edit profile; the system owner has it everywhere */
 registerOrganization(app,{store,accessFor:()=>access,scopedView:data=>data,onChange(){},firebaseDirectory:{}});
 scopes.configure({},()=>store.get().accounts);
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const url='http://127.0.0.1:'+server.address().port+'/employee-admin-api/organization';
 const post=(changes,revision=store.get().revision)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'manager',revision,changes})});
 const response=await post({workspaceStations:['LAX','SFO'],additionalAccounts:[{station:'SFO',account:'CZ'}]});assert.equal(response.status,200);
 const result=await response.json();assert.deepEqual(result.employees.find(p=>p.id==='manager').workspaceStations,['LAX','SFO']);
 const saved=JSON.parse(db.prepare('SELECT data FROM employee_workspace_access WHERE employee_id=?').get('manager').data);assert.deepEqual(saved.stations,['LAX','SFO']);
 for(const position of ['General Manager','Regional Manager']){
  const person={...store.get().employees[0],position};
  assert.deepEqual(scopes.accounts(person).map(a=>a.station).sort(),['LAX','LAX','SFO']);
  assert.equal(workspace.scopeReportEmployee(person,{},JSON.stringify({station:'LAX',account:'CZ'}),store.get().accounts).account,'CZ');
  assert.throws(()=>workspace.scopeReportEmployee(person,{},JSON.stringify({station:'JFK',account:'LH'}),store.get().accounts),e=>e.status===403);
  for(const item of permissions.catalog.filter(item=>item.key.startsWith('report.')))assert.equal(permissions.allowed(person,item.key),true,item.key);
 }
 for(const position of ['Agent','Business Manager','Duty Manager']){const person={...store.get().employees[0],position};assert.deepEqual(workspace.workspaceAccounts(person,{},store.get().accounts),[{station:'LAX',account:'MU'},{station:'SFO',account:'CZ'}]);assert.equal(workspace.scopeReportEmployee(person,{},JSON.stringify({station:'SFO',account:'CZ'}),store.get().accounts).account,'CZ');assert.throws(()=>workspace.scopeReportEmployee(person,{},JSON.stringify({station:'LAX',account:'CZ'}),store.get().accounts),e=>e.status===403);}
 assert.equal((await post({workspaceStations:['FAKE']})).status,400);
 assert.equal((await post({workspaceStations:['LAX'],additionalAccounts:[{station:'SFO',account:'CZ'}]})).status,400);
 const before=store.get().revision;
 assert.equal((await post({workspaceStations:['LAX'],additionalAccounts:[],name:''})).status,400);
 assert.equal(store.get().revision,before);assert.equal(JSON.parse(db.prepare('SELECT data FROM employee_workspace_access WHERE employee_id=?').get('manager').data).stations.length,2);
 assert.equal((await post({workspaceStations:['LAX','SFO','JFK']},0)).status,409);
 const move=await post({station:'SFO',account:'CZ',additionalAccounts:[],workspaceStations:['LAX','SFO']});assert.equal(move.status,200,JSON.stringify(await move.json()));
 assert.equal(store.get().employees.find(p=>p.id==='manager').station,'SFO');
 access={mode:'business-manager',employeeId:'someone',station:'SFO',account:'CZ',editablePositions:['General Manager']};
 assert.equal((await post({workspaceStations:['LAX','SFO','JFK']})).status,403);
 scopes.configureIndividuals(()=>null);scopes.configure({},()=>[]);
});
