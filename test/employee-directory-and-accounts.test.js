import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Database from 'better-sqlite3';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),root='../migration-runtime/has/';
const personal=require(root+'server/personalAccess'),{createEmployeeStore,registerEmployees}=require(root+'server/employees');
const {registerEmployeeDirectory}=require(root+'server/employeeDirectory'),{registerNewAccess}=require(root+'server/newAccessRequests');
const organization=require(root+'public/organization-model'),roleAccounts=require(root+'server/roleAccountAccess');
const mu={station:'LAX',account:'MU'},three={station:'LAX',account:'3U'},ci={station:'LAX',account:'CI'},ops={station:'LAX',account:'OPS'};
const person=(id,position,scope,extra={})=>({id,name:'Example '+id,loginId:id+'@example.test',position,...scope,attach:false,detach:false,spotter:true,...extra});

test('Employee directory, existing sign-in account assignment and independent reporting lines',async()=>{
 const db=new Database(':memory:'),store=createEmployeeStore(db,{importCatalog:false,seed:[
  person('owner','Business Manager',mu,{loginId:'lake@mu.com'}),person('manager','Business Manager',three),person('peer','Business Manager',ci),person('higher','General Manager',mu),
  person('supervisor','Supervisor',mu),person('agent','Agent',mu,{reportsTo:'team:LAX:MU:Supervisor'}),person('cross','Lead',ci),
 ]});
 const profiles={linked:user=>store.get().employees.find(row=>row.id===user.uid)},authenticate=async req=>{const uid=req.get('Authorization')?.slice(7),row=profiles.linked({uid});if(!row)throw Error('Sign in');return {uid,email:row.loginId,...(req.get('X-Test-Preview')?{previewEmployeeId:uid}:{})};};
 const app=express();app.use(express.json());const access=personal.registerPersonalAccess(app,{employees:store,profiles,authenticate});
 registerEmployeeDirectory(app,{employees:store,profiles,authenticate});registerEmployees(app,{store,profiles,authenticate,firebaseDirectory:{}});
 const requests=registerNewAccess(app,{employees:store,profiles,authenticate,firebaseDirectory:{getByEmail:async()=>null}});
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 const call=(path,{as='owner',body,preview=false}={})=>fetch('http://127.0.0.1:'+server.address().port+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+as,'Content-Type':'application/json',...(preview?{'X-Test-Preview':'1'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const grant=(id,scope,rules)=>{const state=access.state(id);return access.save({id,registryVersion:personal.VERSION,revision:state.revision,employeeVersion:state.employeeVersion,accounts:[scope],rules:rules.map(([feature,effect])=>({...scope,feature,effect}))},{uid:'owner',email:'lake@mu.com'});};
 try{
  assert.equal((await call('/employee-api/people',{as:'manager'})).status,200);
  grant('manager',three,[['employee.access','allow']]);
  const search=async q=>(await (await call('/employee-api/people?q='+q,{as:'manager'})).json()).people.map(e=>e.id);
  assert.deepEqual(await search('peer'),[]);assert.deepEqual(await search('higher'),[]);assert.deepEqual(await search('manager'),['manager']);assert.deepEqual(await search('cross'),['cross']);
  const profile='/employee-api/people/cross',detail=await (await call(profile,{as:'manager'})).json();assert.equal(detail.employee.canEdit,true);assert.equal('permissionOverrides' in detail.employee,false);
  let response=await call(profile,{as:'manager',body:{revision:detail.revision,section:'profile',changes:{nickname:'Edited across accounts'}}});assert.equal(response.status,200,await response.clone().text());
  let revision=(await response.json()).revision;
  // PBB IDs are edited only within the editor's own main account, so this cross-account profile's PBB section stays closed.
  response=await call(profile,{as:'manager',body:{revision,section:'pbb',changes:{pbbId:'TEST-41',pbbExpiry:'2027-11-12'}}});assert.equal(response.status,403,await response.clone().text());
  assert.equal((await call(profile,{as:'manager',body:{revision,section:'profile',changes:{position:'Business Manager'}}})).status,400);
  assert.equal((await call(profile,{as:'manager',preview:true,body:{revision,section:'profile',changes:{nickname:'Blocked'}}})).status,403);
  assert.equal((await call('/employee-api/people/manager',{as:'manager',body:{revision,section:'profile',changes:{nickname:'Blocked'}}})).status,403);
  grant('manager',three,[['employee.access','deny']]);assert.equal((await call(profile,{as:'manager'})).status,403);
  grant('agent',mu,[['pbb.access','deny']]);
  const match=await (await call('/new-access-api/check-account',{body:{identifier:'agent@example.test'}})).json();assert.equal(match.employee.id,'agent');assert.equal(match.canAddAccounts,true);assert.deepEqual(match.employee.accounts,[mu]);
  const payload={identifier:'agent@example.test',employeeId:'agent',revision:match.revision,accounts:[mu,three]};
  assert.equal((await call('/new-access-api/existing-accounts',{body:{...payload,accounts:[mu,{station:'ZZZ',account:'XXX'}]}})).status,403);
  response=await call('/new-access-api/existing-accounts',{body:payload});assert.equal(response.status,200,await response.clone().text());assert.deepEqual((await response.json()).employee.accounts,[mu,three]);
  const agent=store.get().employees.find(row=>row.id==='agent');assert.equal(agent.loginId,'agent@example.test');assert.equal(personal.permitted(agent,'pbb.access',true,mu),false);assert.equal(roleAccounts.allows(agent,three,store.get().accounts),true);
  const view=await (await call('/employee-admin-api/organization')).json(),projected=organization.forWorkspace(view.employees,three),target=projected.find(row=>row.id==='agent');
  // Adding an existing employee to an account now assigns that account's manager as the reporting line automatically.
  assert.equal(target.reportsTo,'manager');assert.ok(organization.managersFor(target,view.access,projected).some(row=>row.id==='manager'));
  response=await call('/employee-admin-api/organization/membership-reporting',{body:{id:'agent',scope:three,reportsTo:'manager',revision:view.revision}});assert.equal(response.status,200,await response.clone().text());
  const saved=(await response.json()).employees.find(row=>row.id==='agent');assert.equal(saved.reportsTo,'team:LAX:MU:Supervisor');assert.equal(saved.membershipReporting.find(row=>row.account==='3U').reportsTo,'manager');
  const requestId=randomUUID(),fields={name:'Example new hire',eid:'123456',email:'new@example.test',position:'Agent',...three,rmk:'Training starts Monday.\nPlease confirm when ready.'};
  response=await call('/new-access-api',{as:'manager',body:{requestId,fields}});assert.equal(response.status,200,await response.clone().text());
  const forReviewer=await (await call('/new-access-api/'+requestId)).json();assert.equal(forReviewer.canReview,true);assert.equal(forReviewer.fields.rmk,fields.rmk);
  const {rmk,...withoutRemark}=fields;response=await call('/new-access-api',{as:'manager',body:{requestId:randomUUID(),fields:withoutRemark}});assert.equal(response.status,200,await response.clone().text());
  grant('manager',three,[['employee.access','allow']]);
  const accountRoute='/employee-api/people/cross/accounts';
  const cross=await (await call('/employee-api/people/cross',{as:'manager'})).json();
  // Assignment is station-based: any account at a station both people are assigned to, except CBS and HQ.
  assert.equal(cross.assignment.canChangeMain,false);assert.deepEqual(cross.assignment.available,[three,ci,mu]);
  const change={revision:cross.revision,stations:['LAX'],accounts:[ci,three]};
  assert.equal((await call(accountRoute,{as:'manager',body:{...change,accounts:[three,ci]}})).status,403);
  // MU shares the LAX station and may be assigned now; an account at a station neither manages stays refused.
  assert.equal((await call(accountRoute,{as:'manager',body:{...change,accounts:[ci,{station:'SFO',account:'CZ'}]}})).status,403);
  assert.equal((await call(accountRoute,{as:'manager',preview:true,body:change})).status,403);
  response=await call(accountRoute,{as:'manager',body:change});assert.equal(response.status,200,await response.clone().text());
  assert.deepEqual((await response.json()).employee.additionalAccounts,[three]);
  assert.equal((await call(accountRoute,{as:'manager',body:change})).status,409);
  store.changeAccount({revision:store.get().revision,...ops},{uid:'owner',email:'lake@mu.com'});
  const withOps=await (await call('/employee-api/people/cross')).json();assert.ok(withOps.assignment.available.some(scope=>scope.account==='OPS'));
  response=await call(accountRoute,{body:{revision:withOps.revision,stations:['LAX'],accounts:[ci,ops,three]}});assert.equal(response.status,200,await response.clone().text());
  let updated=await response.json();assert.deepEqual(updated.employee.additionalAccounts,[ops,three]);
  // OPS may be the Main account as well.
  response=await call(accountRoute,{body:{revision:updated.revision,stations:['LAX'],accounts:[ops,ci]}});assert.equal(response.status,200,await response.clone().text());assert.equal((await response.json()).employee.account,'OPS');
  const admin=await (await call('/employee-api/people/agent')).json();assert.equal(admin.assignment.canChangeMain,true);
  const move={revision:admin.revision,stations:['LAX'],accounts:[three,mu]};
  response=await call('/employee-api/people/agent/accounts',{body:move});assert.equal(response.status,200,await response.clone().text());
  const moved=(await response.json()).employee;assert.equal(moved.account,'3U');assert.deepEqual(moved.additionalAccounts,[mu]);
  const organizationView=await (await call('/employee-admin-api/organization')).json();
  const person=organizationView.employees.find(row=>row.id==='agent');
  assert.equal(person.reportsTo,'manager');assert.equal(person.membershipReporting.find(scope=>scope.account==='MU').reportsTo,'team:LAX:MU:Supervisor');
  const stored=store.get().employees.find(row=>row.id==='agent');assert.equal(stored.loginId,'agent@example.test');
  assert.equal(personal.permitted(stored,'pbb.access',true,mu),false);
  assert.equal(roleAccounts.allows(stored,three,store.get().accounts),true);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));requests.close();access.close();db.close();}
});
