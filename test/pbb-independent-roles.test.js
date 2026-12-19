import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb'),items=require('../migration-runtime/has/public/has-pbb-data');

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


const pre=role=>items.filter(x=>x.type==='arrival'&&x.role===role&&x.phase==='pre'&&items.applies(x,{account:'NH'}));
async function act(call,user,id,role,body){const latest=await call(user,'GET','/records/'+id);const r=await call(user,'POST','/records/'+id,{role,revision:latest.body.revision,...body});assert.equal(r.status,200,JSON.stringify(r.body));return r.body;}
const sig=[[[0.1,0.1],[0.5,0.5]]];

test('the Driver starts movement without waiting for the Spotter, and the Spotter can still finish afterwards',async t=>{
 const {call,open}=await setup(t);
 const rec=(await open('a','spotter')).body;await open('c','driver');
 for(const x of pre('driver'))await act(call,'c',rec.id,'driver',{action:'answer',itemId:x.id,value:true});
 await act(call,'c',rec.id,'driver',{action:'ready',value:true});
 const moving=await act(call,'c',rec.id,'driver',{action:'move'});
 assert.ok(moving.movingAt);assert.equal(moving.ready.spotter,null);
 for(const x of pre('spotter'))await act(call,'a',rec.id,'spotter',{action:'answer',itemId:x.id,value:true});
 await act(call,'a',rec.id,'spotter',{action:'ready',value:true});
 const spotterSigned=await act(call,'a',rec.id,'spotter',{action:'sign',strokes:sig});
 assert.ok(spotterSigned.signatures.spotter);assert.equal(spotterSigned.completedAt,undefined);
 await act(call,'c',rec.id,'driver',{action:'answer',itemId:'floor',value:true});
 await act(call,'c',rec.id,'driver',{action:'dock'});
 const docked=(await call('c','GET','/records/'+rec.id)).body;assert.ok(docked.dockedAt);assert.ok(docked.signatures.spotter);
});

test('the Driver still cannot move before their own pre-movement checks, and the Spotter still signs only after their own checks',async t=>{
 const {call,open}=await setup(t);
 const rec=(await open('a','spotter')).body;await open('c','driver');
 const latest=await call('c','GET','/records/'+rec.id);
 const early=await call('c','POST','/records/'+rec.id,{role:'driver',revision:latest.body.revision,action:'move'});
 assert.equal(early.status,409);
 const sign=await call('a','POST','/records/'+rec.id,{role:'spotter',revision:latest.body.revision,action:'sign',strokes:sig});
 assert.notEqual(sign.status,200);
});
