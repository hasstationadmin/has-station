import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb');

async function setup(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 const clock={now:new Date('2026-12-03T19:00:00Z')};
 const people=['a','b','c','d'].map(id=>({id,name:'Person '+id.toUpperCase(),position:'Agent',station:'LAX',account:'NH',pbbId:'P'+id,pbbExpiry:'2027-12-31'}));
 const app=express();app.use(express.json());
 const service=registerHasPbb(app,{store:{db,now:()=>clock.now},employees:{db,get:()=>({accounts:people,employees:people})},profiles:{status(){},linked:u=>people.find(p=>p.id===u.uid)},authenticate:async req=>({uid:req.headers['x-test-user'],email:req.headers['x-test-user']+'@example.com'}),sendProblemEmail:async()=>{}});t.after(()=>service.close());
 const days=[1,2,3,4,5,6,7];db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify({revision:1,pairs:[{id:'p',station:'LAX',account:'NH',inbound:{flightNo:'NH106',days,standardTime:'17:50',daylightTime:'18:50'},outbound:{flightNo:'NH105',days,standardTime:'00:10',daylightTime:'01:10'}}]}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port+'/has-pbb-api';
 const call=async(user,method,path,body)=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json','x-test-user':user},body:body&&JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null)};};
 const open=(user,role)=>call(user,'POST','/records',{role,flightNo:'NH106',movement:'arrival',gate:'134',bridge:'L2'});
 return {call,open};
}

test('a second Spotter takes over the Spotter role and the first one is moved out',async t=>{
 const {call,open}=await setup(t);
 const first=await open('a','spotter');assert.equal(first.status,201);assert.equal(first.body.owners.spotter,'a');
 const second=await open('b','spotter');assert.equal(second.status,201);assert.equal(second.body.id,first.body.id);
 assert.equal(second.body.owners.spotter,'b');
 assert.deepEqual(second.body.takeovers.map(x=>[x.role,x.from,x.to,x.toName]),[['spotter','a','b','Person B']]);
 const stale=await call('a','POST','/records/'+first.body.id,{role:'spotter',revision:second.body.revision,action:'ready',value:false});
 assert.equal(stale.status,403);assert.match(stale.body.error,/took over this role/);
});

test('a second Driver takes over only the Driver role',async t=>{
 const {open}=await setup(t);
 await open('a','spotter');
 const d1=await open('c','driver');assert.equal(d1.status,201,JSON.stringify(d1.body));assert.equal(d1.body.owners.driver,'c');
 const d2=await open('d','driver');assert.equal(d2.body.owners.driver,'d');assert.equal(d2.body.owners.spotter,'a');
});

test('a Spotter never displaces the Driver and a Driver never displaces the Spotter',async t=>{
 const {open}=await setup(t);
 await open('a','spotter');await open('c','driver');
 const spotterOpensDriver=await open('a','driver');
 assert.equal(spotterOpensDriver.body.owners.driver,'c');assert.equal(spotterOpensDriver.body.owners.spotter,'a');
 const driverOpensSpotter=await open('c','spotter');
 assert.equal(driverOpensSpotter.body.owners.spotter,'a');assert.equal(driverOpensSpotter.body.owners.driver,'c');
 assert.equal(driverOpensSpotter.body.takeovers,undefined);
});
