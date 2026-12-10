import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
import { createRolePermissions } from '../server/role-permissions.js';
const require=createRequire(import.meta.url);
const policy=require('../migration-runtime/has/public/employee-permissions.js');
const positions=require('../migration-runtime/has/public/employee-positions.js');
const {pagePermissions}=require('../migration-runtime/has/server/pagePermissions.js');

test('individual grants cannot override Role permissions; administrator access remains',()=>{
 policy.configureRoles({});
 assert.equal(policy.allowed({position:'Agent',permissionOverrides:{'report.da':true}},'report.da'),false);
 assert.equal(policy.allowed({position:'Senior Supervisor',permissionOverrides:{'report.da':false}},'report.da'),true);
 policy.configureRoles({Agent:{'report.da':false}});
 assert.equal(policy.allowed({position:'Agent',isServerOwner:true},'report.da'),true);
 assert.equal(policy.allowed({position:'Agent',isServerOwner:true,accountDisabled:true},'report.da'),false);
 policy.configureRoles({});
});
test('a Role change applies uniformly and rejects stale writes',()=>{
 const db=new Database(':memory:');const service=createRolePermissions({db,policy,positions,isAdmin:()=>true});
 // Report access comes from Senior Supervisor up; Agent, Lead and Supervisor roles cannot be given it.
 service.save({revision:0,role:'Senior Supervisor',permissions:{'report.da':false}});
 assert.equal(policy.allowed({id:'one',position:'Senior Supervisor'},'report.da'),false);
 assert.equal(policy.allowed({id:'two',position:'Senior Supervisor',permissionOverrides:{'report.da':true}},'report.da'),false);
 service.save({revision:1,role:'Agent',permissions:{'report.da':true}});
 assert.equal(policy.allowed({id:'three',position:'Agent'},'report.da'),false);
 assert.throws(()=>service.save({revision:0,role:'Senior Supervisor',permissions:{'report.da':true}}),e=>e.status===409);
 assert.throws(()=>service.save({revision:2,role:'Senior Supervisor',permissions:{unknown:true}}),e=>e.status===400);
 db.close();policy.configureRoles({});
});
test('home button visibility can be saved per Role and defaults to visible',()=>{
 const db=new Database(':memory:');const service=createRolePermissions({db,policy,positions,isAdmin:()=>true});
 try{assert.equal(policy.allowed({position:'Agent'},'home.pbb'),true);/* Agents never see Updates, so it is not an Agent setting. */assert.equal(policy.allowed({position:'Agent'},'home.updates'),false);service.save({revision:0,role:'Agent',permissions:{'home.pbb':false,'home.approvals':false,'home.reports':true}});assert.equal(policy.allowed({position:'Agent'},'home.pbb'),false);assert.equal(policy.allowed({position:'Agent'},'home.reports'),true);assert.equal(policy.allowed({position:'Supervisor'},'home.pbb'),true);assert.equal(policy.allowed({position:'Agent',isServerOwner:true},'home.pbb'),true);}finally{db.close();policy.configureRoles({});}
});
test('employee and account page allowlists no longer grant access',()=>{
 const db=new Database(':memory:');const page=pagePermissions(db,'has-report',()=>[]);
 db.prepare('INSERT INTO page_view_permissions VALUES(?,?,?,?,?)').run('has-report',1,JSON.stringify(['Supervisor']),JSON.stringify(['agent-id']),JSON.stringify([{station:'LAX',account:'MU'}]));
 assert.equal(page.allows({}, {id:'agent-id',position:'Agent',station:'LAX',account:'MU'},true),false);
 assert.equal(page.allows({}, {id:'another',position:'Supervisor',station:'LAX',account:'MU'},true),true);
 assert.equal(page.allows({email:'lake.xia@hallmark-aviation.com'},null,true),true);
 db.close();
});
test('only administrator accounts can edit the Role matrix',async()=>{
 const db=new Database(':memory:');const app=express();app.use(express.json());
 createRolePermissions({db,policy,positions,isAdmin:u=>u.email==='owner@example.com'}).register(app,async req=>({email:req.get('x-test-user')}));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 try{
  const url=`http://127.0.0.1:${server.address().port}/role-permissions-api`;
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','x-test-user':'staff@example.com'},body:JSON.stringify({revision:0,role:'Agent',permissions:{'report.da':true}})});
  assert.equal(response.status,403);assert.equal(db.prepare('SELECT revision FROM station_role_permissions').get().revision,0);
 }finally{await new Promise(resolve=>server.close(resolve));db.close();policy.configureRoles({});}
});
