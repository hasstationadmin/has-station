import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
import {parseHTML} from 'linkedom';

const require=createRequire(import.meta.url);
const {createEmployeeStore}=require('../migration-runtime/has/server/employees.js');
const {registerProfiles}=require('../migration-runtime/has/server/employeeProfiles.js');
const {registerHasReports}=require('../migration-runtime/has/server/hasReports.js');
const approval=require('../migration-runtime/has/server/approvalAccountScope.js');
const groups=require('../migration-runtime/has/public/employee-account-groups.js');
const policy=require('../migration-runtime/has/public/employee-permissions.js');

const brand='/assets/home-hallmark-transparent-v1.png';
const headerPages=[
  'migration-runtime/has/public/home.html',
  'migration-runtime/has/public/workspace-shell.js',
  'migration-runtime/has/public/hr.html',
  'migration-runtime/has/public/qa.html',
  'migration-runtime/has/public/has-pbb-dashboard.html',
  'migration-runtime/has/public/has-pbb.html',
  'migration-runtime/has/public/has-login.html',
];

function seedEmployees(){
  const db=new Database(':memory:');
  const store=createEmployeeStore(db,{importCatalog:true,seed:[
    // Report access is a role default from Senior Supervisor up.
    {id:'sup',name:'Supervisor',position:'Senior Supervisor',station:'LAX',account:'MU',additionalAccounts:[{station:'LAX',account:'CZ'}],loginId:'sup@example.com'},
    {id:'lead',name:'Lead',position:'Lead',station:'LAX',account:'MU',additionalAccounts:[{station:'LAX',account:'NH'}],loginId:'lead@example.com'},
    {id:'agent',name:'Agent',position:'Agent',station:'LAX',account:'MU',additionalAccounts:[{station:'LAX',account:'CZ'}],loginId:'agent@example.com'},
    {id:'solo',name:'Solo',position:'Supervisor',station:'LAX',account:'QR',loginId:'solo@example.com'},
    {id:'admin',name:'Admin',position:'Agent',station:'LAX',account:'MU',loginId:'tamsun10@gmail.com'},
  ]});
  return {db,store};
}

function userFor(row,uid){
  return {uid,email:row.loginId,emailVerified:true,provider:'password',employeeId:row.id};
}

async function listen(app){
  const server=await new Promise(resolve=>app.listen(0,'127.0.0.1',function(){resolve(this);}));
  return {server,base:`http://127.0.0.1:${server.address().port}`};
}

test('header brand uses the Hallmark company logo',()=>{
  for(const file of headerPages){
    const text=fs.readFileSync(file,'utf8');
    assert.equal(text.includes(brand),true,file);
    assert.equal(text.includes('/assets/has-station-logo-transparent-v2.png'),false,file);
  }
  const portal=fs.readFileSync('scripts/prepare-portal.cjs','utf8');
  assert.equal(portal.includes("replaceAll('/assets/home-hallmark-transparent-v1.png', '/assets/has-station-logo-transparent-v2.png')"),false);
  assert.equal(policy.catalog.find(item=>item.key==='report.da').scope,'Selected account');
});

test('report pages follow the selected account and reject unassigned accounts',async()=>{
  policy.configureRoles({});
  const {db,store}=seedEmployees();
  const app=express();
  app.use(express.json());
  const profiles={linked(user){const row=store.get().employees.find(employee=>employee.id===user.employeeId);return row?{...row}:null;}};
  const reports=registerHasReports(app,{employees:store,profiles,authenticate:async req=>JSON.parse(req.get('x-test-user')),reportDb:db});
  registerProfiles(app,{employees:store,authenticate:async req=>JSON.parse(req.get('x-test-user'))});
  const link=store.db.prepare('INSERT INTO employee_accounts VALUES(?,?,?,?)');
  for(const id of ['sup','lead','agent','solo','admin'])link.run(id,id,'password',new Date().toISOString());
  const sup=store.get().employees.find(row=>row.id==='sup');
  const lead=store.get().employees.find(row=>row.id==='lead');
  const solo=store.get().employees.find(row=>row.id==='solo');
  const admin=store.get().employees.find(row=>row.id==='admin');
  const {server,base}=await listen(app);
  const call=async(path,person,scope)=>{
    const headers={'x-test-user':JSON.stringify(userFor(person,person.id))};
    if(scope)headers['X-Workspace-Account']=JSON.stringify(scope);
    const response=await fetch(base+path,{headers});
    const body=await response.json();
    return {status:response.status,body};
  };
  try{
    const main=await call('/has-report-api/context',sup);
    assert.equal(main.status,200);
    assert.deepEqual(main.body.scope,{station:'LAX',account:'MU'});
    assert.equal(main.body.permissions.da,true);

    const switched=await call('/has-report-api/context',sup,{station:'lax',account:'cz'});
    assert.equal(switched.status,200);
    assert.deepEqual(switched.body.scope,{station:'LAX',account:'CZ'});
    assert.equal(switched.body.permissions.wwh,true);

    const denied=await call('/has-report-api/context',sup,{station:'LAX',account:'QR'});
    assert.equal(denied.status,403);
    assert.match(denied.body.error,/not assigned/);

    const forged=await call('/has-report-api/da/2026-11',sup,{station:'NOPE',account:'ZZ'});
    assert.equal(forged.status,403);

    const invalid=await call('/has-report-api/context',sup);
    // no scope above; invalid header checked separately
    assert.equal(invalid.status,200);
    const bad=await fetch(base+'/has-report-api/context',{headers:{'x-test-user':JSON.stringify(userFor(sup,'sup')),'X-Workspace-Account':'{'}});
    assert.equal(bad.status,400);

    // Agent, Lead and Supervisor roles have no report access; reports start at Senior Supervisor.
    const leadReport=await call('/has-report-api/da/2026-11',lead,{station:'LAX',account:'NH'});
    assert.equal(leadReport.status,403);
    const leadHours=await call('/has-report-api/wwh/2026-11',lead,{station:'LAX',account:'NH'});
    assert.equal(leadHours.status,403);

    const muSheet=await call('/has-report-api/da/2026-11',sup);
    const czSheet=await call('/has-report-api/da/2026-11',sup,{station:'LAX',account:'CZ'});
    assert.equal(muSheet.body.cells.C4.value,'LAX/MU');
    assert.equal(czSheet.body.cells.C4.value,'LAX/CZ');
    const editable=Object.entries(czSheet.body.cells).find(([,cell])=>cell.editable&&!cell.webOnly);
    assert.ok(editable);
    const [address]=editable;
    db.prepare('INSERT INTO has_reports VALUES(?,?,?,?)').run(JSON.stringify(['LAX','MU']),'da','2026-11',JSON.stringify({revision:3,values:{[address]:'MU-ONLY'}}));
    db.prepare('INSERT INTO has_reports VALUES(?,?,?,?)').run(JSON.stringify(['LAX','CZ']),'da','2026-11',JSON.stringify({revision:4,values:{[address]:'CZ-ONLY'}}));
    const muData=await call('/has-report-api/da/2026-11',sup);
    const czData=await call('/has-report-api/da/2026-11',sup,{station:'LAX',account:'CZ'});
    assert.equal(muData.body.cells[address].value,'MU-ONLY');
    assert.equal(czData.body.cells[address].value,'CZ-ONLY');
    assert.equal(muData.body.revision,3);
    assert.equal(czData.body.revision,4);

    const soloReport=await call('/has-report-api/context',solo);
    assert.deepEqual(soloReport.body.scope,{station:'LAX',account:'QR'});
    const soloOther=await call('/has-report-api/context',solo,{station:'LAX',account:'MU'});
    assert.equal(soloOther.status,403);

    const adminReport=await call('/has-report-api/da/2026-11',admin,{station:'LAX',account:'QR'});
    assert.equal(adminReport.status,200);
    assert.equal(adminReport.body.scope.account,'QR');
    assert.equal(adminReport.body.cells.C4.value,'LAX/QR');
    const adminUnknown=await call('/has-report-api/context',admin,{station:'ZZZ',account:'NO'});
    assert.equal(adminUnknown.status,403);

    const workspace=await call('/profile-api/workspace',sup);
    assert.equal(workspace.body.allAccounts,false);
    assert.deepEqual(workspace.body.accounts.map(scope=>scope.account),['MU','CZ']);
    const adminWorkspace=await call('/profile-api/workspace',admin);
    assert.equal(adminWorkspace.body.allAccounts,true);
    assert.equal(adminWorkspace.body.accounts[0].account,'MU');
    assert.equal(adminWorkspace.body.accounts.length,groups.catalog.length);
    assert.equal(adminWorkspace.body.accounts.some(scope=>scope.account==='QR'),true);
    const soloWorkspace=await call('/profile-api/workspace',solo);
    assert.equal(soloWorkspace.body.accounts.length,1);
    assert.deepEqual(soloWorkspace.body.accounts[0],{station:'LAX',account:'QR'});

    const filed={id:'sup',station:'LAX',account:'CZ'};
    assert.deepEqual(approval.requesterScope(filed,store),{station:'LAX',account:'CZ'});
    assert.deepEqual(approval.requesterScope({id:'sup',station:'LAX',account:'QR'},store),{station:'LAX',account:'MU'});
    assert.deepEqual(approval.requesterScope({id:'admin',station:'LAX',account:'QR'},store),{station:'LAX',account:'QR'});
    assert.equal(approval.eligible('Business Manager',{position:'Business Manager',station:'LAX',account:'CZ'},filed,store),true);
    assert.equal(approval.eligible('Business Manager',{position:'Business Manager',station:'LAX',account:'MU'},filed,store),false);
    assert.deepEqual(approval.requesterScope(sup,store),{station:'LAX',account:'MU'});
  }finally{
    reports.close();
    await new Promise(resolve=>server.close(resolve));
    db.close();
    policy.configureRoles({});
  }
});

test('flight account sends the stored account before report requests',()=>{
  const {window,document}=parseHTML('<html><head></head><body><header class="home-topbar"><a class="home-brand" href="/home"><img src="'+brand+'"></a><div id="flight-account"></div></header></body></html>');
  const stored=new Map([['workspace-account:user-1',JSON.stringify({station:'LAX',account:'CZ'})]]);
  const sessionStorage={getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value),removeItem:key=>stored.delete(key)};
  const localStorage={getItem:()=>null,setItem(){},removeItem(){}};
  const user={uid:'user-1',email:'sup@example.com',displayName:'Supervisor',providerData:[]};
  const firebase={apps:[1],auth:()=>({currentUser:user,onAuthStateChanged(cb){cb(user);},signOut:async()=>{}})};
  window.firebase=firebase;
  window.fetch=async()=>({ok:true,json:async()=>({state:'ready',profile:{name:'Supervisor',station:'LAX',account:'MU',additionalAccounts:[{station:'LAX',account:'CZ'}]}})});
  window.matchMedia=()=>({matches:false,addEventListener(){}});
  const context={window,document,location:{origin:'https://has-station.com',pathname:'/has-report',href:'https://has-station.com/has-report',assign(){},replace(){}},URL,MutationObserver:class{observe(){}},CustomEvent:window.CustomEvent,sessionStorage,localStorage,firebase,fetch:window.fetch,matchMedia:window.matchMedia,setTimeout,clearTimeout,alert(){}};
  vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/flight-account.js','utf8'),context);
  assert.equal(window.workspaceAccountReady,true);
  assert.equal(window.workspaceHeaders()['X-Workspace-Account'],JSON.stringify({station:'LAX',account:'CZ'}));
  assert.equal(document.querySelector('header .home-brand img').getAttribute('src'),brand);
});
