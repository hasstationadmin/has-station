import test from 'node:test';import assert from 'node:assert/strict';import Database from 'better-sqlite3';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),personal=require('../migration-runtime/has/server/personalAccess'),positions=require('../migration-runtime/has/public/employee-positions'),policy=require('../migration-runtime/has/public/employee-permissions'),model=require('../migration-runtime/has/public/organization-model');
test('Senior Supervisor retains its title and shares Business Manager defaults and edits in both directions',()=>{
 const db=new Database(':memory:');const data={employees:[],accounts:[{station:'SFO',account:'FJ'},{station:'SFO',account:'CZ'}]},employees={db,get:()=>data,getAll:()=>data},service=personal.createPersonalAccess({employees});try{
 assert.equal(positions.normalize('Senior Supervisor'),'Senior Supervisor');assert.equal(positions.permissionRole('Senior Supervisor'),'Business Manager');assert(!positions.valid('Sr. Supervisor'));assert.equal(model.rank('Senior Supervisor'),7);
 for(const feature of personal.registry)assert.equal(service.roleDefault({position:'Senior Supervisor'},feature.key),service.roleDefault({position:'Business Manager'},feature.key),feature.key);
 for(const feature of policy.catalog)assert.equal(policy.defaultAllowed({position:'Senior Supervisor'},feature.key),policy.defaultAllowed({position:'Business Manager'},feature.key),feature.key);
 const actor={uid:'owner',email:'lake@mu.com'},save=(role,permissions)=>service.saveRole({role,revision:service.roleState(role).revision,registryVersion:personal.VERSION,permissions},actor);
 save('Business Manager',{'pbb.dashboard':false});assert.equal(service.roleState('Senior Supervisor').roleDefaults['pbb.dashboard'],false);
 const saved=save('Senior Supervisor',{'pbb.dashboard':true});assert.equal(saved.role,'Senior Supervisor');assert.deepEqual(service.roleState('Business Manager').roleDefaults,saved.roleDefaults);assert.equal(db.prepare('SELECT COUNT(*) n FROM personal_role_defaults').get().n,1);
 assert.throws(()=>save('Senior Supervisor',{'security.resetPasskey':true}),/cannot be assigned/);
 }finally{db.close();}
});
test('Senior Supervisors manage lower employees and delete only within their main-account scope',()=>{
 const senior={id:'senior',name:'Senior',position:'Senior Supervisor',station:'SFO',account:'FJ'},supervisor={id:'sup',name:'Supervisor',position:'Supervisor',station:'SFO',account:'FJ',reportsTo:'senior'},agent={id:'agent',name:'Agent',position:'Agent',station:'SFO',account:'FJ',reportsTo:'team:SFO:FJ:Supervisor'},other={...agent,id:'other',account:'CZ'},rows=[senior,supervisor,agent,other],access={mode:'business-manager',employeeId:'senior',station:'SFO',account:'FJ',editablePositions:['Supervisor','Lead','Agent']};
 assert(model.canEdit(agent,access,rows));assert(model.canDelete(agent,access,rows));assert(!model.canDelete(other,access,rows));assert(!model.canDelete(senior,access,rows));assert(!model.canDelete(agent,{...access,readOnly:true},rows));assert(!model.canDelete(agent,{...access,employeeId:'sup'},rows));assert.equal(model.applyDefaultReporting([senior,{...supervisor,reportsTo:''}])[1].reportsTo,'team:SFO:FJ:Senior Supervisor');
});

test('Senior Supervisor can view and edit lower profiles through the real Account API but not other accounts',async t=>{
 const express=(await import('express')).default,db=new Database(':memory:');const {createEmployeeStore,registerEmployees}=require('../migration-runtime/has/server/employees');
 const scope={station:'SFO',account:'FJ'},seed=[{id:'senior',name:'Senior',position:'Senior Supervisor',loginId:'senior@example.test',...scope},{id:'sup',name:'Supervisor',position:'Supervisor',reportsTo:'senior',...scope},{id:'agent',name:'Agent',position:'Agent',reportsTo:'team:SFO:FJ:Supervisor',...scope},{id:'other',name:'Other',position:'Agent',station:'SFO',account:'CZ'}].map(row=>({attach:false,detach:false,spotter:false,...row})),store=createEmployeeStore(db,{seed,importCatalog:false});
 const profiles={linked:u=>store.get().employees.find(row=>row.id===u.uid)},authenticate=async()=>({uid:'senior',email:'senior@example.test'}),app=express();app.use(express.json());const service=personal.registerPersonalAccess(app,{employees:store,profiles,authenticate});registerEmployees(app,{store,profiles,authenticate,firebaseDirectory:{}});
 const bm=service.roleState('Business Manager');service.saveRole({registryVersion:personal.VERSION,role:'Business Manager',revision:bm.revision,permissions:bm.roleDefaults},{uid:'owner',email:'lake@mu.com'});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));service.close();db.close();});
 const call=body=>fetch('http://127.0.0.1:'+server.address().port+'/employee-admin-api/organization',{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const response=await call(),view=await response.json();assert.equal(response.status,200);assert.equal(view.access.canOperate,true);assert(view.access.profileEditableEmployeeIds.includes('agent'));assert(!view.accounts.some(row=>row.account==='CZ'));
 const saved=await call({id:'agent',revision:view.revision,changes:{nickname:'Updated by senior'}});assert.equal(saved.status,200,await saved.clone().text());assert.equal(store.get().employees.find(row=>row.id==='agent').nickname,'Updated by senior');assert.equal((await call({id:'other',revision:store.get().revision,changes:{nickname:'No'}})).status,403);
});

test('Senior Supervisor reports to the local Business Manager when one exists',()=>{
 const rows=[{id:'gm',name:'GM',position:'General Manager',station:'HQ',account:'HQ'},{id:'bm',name:'BM',position:'Business Manager',station:'SFO',account:'QR'},{id:'senior',name:'Senior',position:'Senior Supervisor',station:'SFO',account:'QR'}];const result=model.applyDefaultReporting(rows);assert.equal(result.find(r=>r.id==='senior').reportsTo,'bm');assert.equal(result.find(r=>r.id==='bm').reportsTo,'gm');
});
