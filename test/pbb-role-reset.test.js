import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb'),items=require('../migration-runtime/has/public/has-pbb-data');

async function setup(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 const clock={now:new Date('2026-12-03T19:00:00Z')};
 const people=['a','b','c'].map(id=>({id,name:'Person '+id.toUpperCase(),position:'Agent',station:'SFO',account:'NH',pbbId:'P'+id,pbbExpiry:'2027-12-31'}));
 const app=express();app.use(express.json());
 const service=registerHasPbb(app,{store:{db,now:()=>new Date(clock.now=new Date(clock.now.getTime()+1000))},employees:{db,get:()=>({accounts:people,employees:people})},profiles:{status(){},linked:u=>people.find(p=>p.id===u.uid)},authenticate:async req=>({uid:req.headers['x-test-user'],email:req.headers['x-test-user']+'@example.com'}),buildPdf:async()=>Buffer.from('%PDF-1.4'),sendProblemEmail:async()=>{}});t.after(()=>service.close());
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const call=async(user,path,body)=>{const r=await fetch('http://127.0.0.1:'+server.address().port+'/has-pbb-api'+path,{method:'POST',headers:{'Content-Type':'application/json','x-test-user':user},body:JSON.stringify(body)}),json=await r.json();assert(r.ok,JSON.stringify(json));return json;};
 const open=(user,role,gate='G09')=>call(user,'/records',{role,flightNo:'NH106',movement:'arrival',gate,bridge:'L2'});
 // Reads the revision fresh so delivery updates after completion do not matter.
 const act=(user,role,id,body)=>call(user,'/records/'+id+(body.action==='reset'?'/reset':''),{role,revision:service.get(id).revision,...body});
 const answer=async(user,role,id,phase)=>{for(const x of items.filter(x=>items.applies(x,service.get(id))&&(x.type||'arrival')==='arrival'&&x.role===role&&x.phase===phase))await act(user,role,id,{action:'answer',itemId:x.id,value:true});};
 const sign={action:'sign',strokes:[[[0.1,0.1],[0.5,0.5]]]};
 const spotter=async (user,gate)=>{const {id}=await open(user,'spotter',gate);await answer(user,'spotter',id,'pre');await act(user,'spotter',id,{action:'ready',value:true});return act(user,'spotter',id,sign);};
 const driver=async (user,gate)=>{const {id}=await open(user,'driver',gate);await answer(user,'driver',id,'pre');await act(user,'driver',id,{action:'ready',value:true});await act(user,'driver',id,{action:'move'});await answer(user,'driver',id,'movement');await act(user,'driver',id,{action:'dock'});await answer(user,'driver',id,'after');return act(user,'driver',id,{...sign,blockTime:'11:05'});};
 const history=()=>db.prepare('SELECT role,employee_id FROM employee_pbb_history ORDER BY id').all().map(h=>h.role+':'+h.employee_id);
 return {call,open,act,spotter,driver,history,service,clock};
}

test('a Driver reset clears only the Driver part and keeps the Spotter signature',async t=>{
 const {act,spotter,driver,history}=await setup(t);
 const signed=await spotter('a'),done=await driver('b');assert(done.completedAt);
 const r=await act('b','driver',done.id,{action:'reset'});
 assert.deepEqual(r.signatures,{spotter:signed.signatures.spotter});assert.deepEqual(r.answers.spotter,signed.answers.spotter);assert.equal(r.ready.spotter,true);assert.deepEqual(r.owners,{spotter:'a'});
 assert.deepEqual(r.answers.driver,{});assert.equal(r.ready.driver,null);
 for(const field of ['completedAt','movingAt','dockedAt','blockTime','driverQualification'])assert.equal(r[field],undefined,field);
 const again=await driver('c');assert(again.completedAt);assert.equal(again.signatures.driver.employeeId,'c');assert.equal(again.signatures.spotter.at,signed.signatures.spotter.at);
 assert.deepEqual(history(),['spotter:a','driver:b','driver:c']);
});

test('a Spotter reset clears only the Spotter part and keeps the Driver signature and movement',async t=>{
 const {act,spotter,driver,history}=await setup(t);
 const signed=await driver('b');await spotter('a');
 const r=await act('a','spotter',signed.id,{action:'reset'});
 assert.equal(r.completedAt,undefined);assert.deepEqual(r.signatures,{driver:signed.signatures.driver});assert.deepEqual(r.answers,{driver:signed.answers.driver,spotter:{}});assert.deepEqual(r.owners,{driver:'b'});
 for(const field of ['movingAt','dockedAt','blockTime','driverQualification'])assert.deepEqual(r[field],signed[field],field);
 const again=await spotter('c');assert(again.completedAt);assert.equal(again.signatures.driver.at,signed.signatures.driver.at);
 assert.deepEqual(history(),['driver:b','spotter:a','spotter:c']);
});

test('the kept signature still protects the checklist from the two-hour cleanup, and both resets clear everything',async t=>{
 const {act,spotter,driver,service,clock}=await setup(t);
 await spotter('a');const {id}=await driver('b');await act('b','driver',id,{action:'reset'});
 clock.now=new Date(clock.now.getTime()+3*3600000);service.pruneIncomplete();assert(service.get(id).signatures.spotter);
 const r=await act('a','spotter',id,{action:'reset'});assert.deepEqual([r.signatures,r.owners,r.answers],[{},{},{driver:{},spotter:{}}]);
});

test('G09 and G9 are the same gate for the gate lock and the checklist',async t=>{
 const {call,open,spotter,driver}=await setup(t);
 await call('a','/gate',{flightNo:'NH106',gate:'G09',role:'spotter'});await call('b','/gate',{flightNo:'NH106',gate:'G9',role:'driver'});
 const signed=await spotter('a','G09'),done=await driver('b','G9');
 assert.equal(done.id,signed.id);assert(done.completedAt);assert.equal(done.signatures.spotter.at,signed.signatures.spotter.at);assert.equal(done.resetToken,undefined);
 await assert.rejects(open('c','driver','G90'),/Gate number is locked/);
});

test('another gate keeps the other role\'s signature and restarts only the opener',async t=>{
 const {spotter,driver,history}=await setup(t);
 const signed=await spotter('a','G09'),done=await driver('b','G10');
 assert.equal(done.gate,'G10');assert(done.completedAt);assert.equal(done.signatures.spotter.at,signed.signatures.spotter.at);
 assert.deepEqual(done.gateChanges.map(g=>[g.from,g.to,g.by]),[['G09','G10','b']]);assert.deepEqual(history(),['spotter:a','driver:b']);
});

test('another gate never clears a completed checklist, a section the opener signed, or a bridge movement in progress',async t=>{
 const {open,act,spotter,driver,service}=await setup(t);
 const {id}=await spotter('a','G09');const same=await open('a','spotter','G11');assert.equal(same.gate,'G09');assert(same.signatures.spotter);
 await act('a','spotter',id,{action:'reset'});
 const signed=await driver('b','G09');assert.equal(signed.completedAt,undefined);
 const moved=await open('a','spotter','G12');assert.equal(moved.gate,'G12');assert.equal(moved.movingAt,signed.movingAt);assert(moved.signatures.driver);
 const done=await spotter('a','G12');assert(done.completedAt);
 await open('c','driver','G13');assert.equal(service.get(id).gate,'G12');assert.deepEqual(service.get(id).signatures,done.signatures);
});

test('unsigned checks still restart at another gate',async t=>{
 const {open,act}=await setup(t);
 const first=await open('a','spotter','G09');await act('a','spotter',first.id,{action:'answer',itemId:'cables',value:true});
 const next=await open('b','driver','G10');assert.deepEqual([next.answers,next.owners,next.gate],[{driver:{},spotter:{}},{driver:'b'},'G10']);
});
