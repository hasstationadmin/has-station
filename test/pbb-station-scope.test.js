import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url);
const root=path.resolve(process.env.HAS_PBB_TEST_ROOT||'migration-runtime/has');
const {registerHasPbb}=require(path.join(root,'server/hasPbb.js'));
const roles=require(path.join(root,'server/roleAccountAccess.js'));
const owner=require(path.join(root,'server/serverOwners.js')).emails.values().next().value;

test('PBB account confirmation and operations stay in the profile station for LAX, DFW and JFK',async t=>{
 const db=new Database(':memory:');t.after(()=>db.close());
 const catalog=[{station:'LAX',account:'MU'},{station:'LAX',account:'OPS'},{station:'DFW',account:'QF'},{station:'JFK',account:'CI'}];
 let person={id:'employee',name:'Station employee',position:'Agent',station:'LAX',account:'OPS'};
 roles.configure({Agent:{mode:'all',accounts:[]}},()=>catalog);
 roles.configureIndividuals(()=>({stations:['LAX','DFW','JFK']}));
 t.after(()=>{roles.configure({},()=>[]);roles.configureIndividuals(()=>null);});
 const app=express();app.use(express.json());
 const service=registerHasPbb(app,{store:{db,now:()=>new Date('2026-11-19T22:00:00Z')},employees:{get:()=>({accounts:catalog,employees:[person]})},profiles:{status(){},linked:()=>person},authenticate:async()=>({uid:'test',email:'staff@example.test'}),buildPdf:async()=>Buffer.from('test'),sendProblemEmail:async()=>{}});
 t.after(()=>service.close?.());
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port+'/has-pbb-api';
 for(const scenario of [{station:'LAX',account:'OPS',position:'Agent'},{station:'DFW',account:'QF',position:'Agent',loginId:owner},{station:'JFK',account:'CI',position:'Agent'},{station:'DFW',account:'',stationOnly:true,position:'General Manager'}]){
  person={id:'employee',name:'Station employee',additionalAccounts:[{station:'JFK',account:'CI'}],...scenario};
  const response=await fetch(base+'/context');assert.equal(response.status,200,JSON.stringify(scenario));
  const context=await response.json();assert.ok(context.accounts.length>0);
  assert.ok(context.accounts.every(scope=>scope.station===person.station));assert.equal(context.employee.station,person.station);
  const own=catalog.find(scope=>scope.station===person.station),foreign=catalog.find(scope=>scope.station!==person.station),query=new URLSearchParams(foreign);
  assert.equal((await fetch(base+'/context?'+new URLSearchParams(own))).status,200);
  assert.equal((await fetch(base+'/context?'+query)).status,403);
  assert.equal((await fetch(base+'/records?'+query)).status,403);
  assert.equal((await fetch(base+'/records?'+query,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
  assert.equal((await fetch(base+'/context',{headers:{'X-Workspace-Account':JSON.stringify(foreign)}})).status,403);
 }
});
