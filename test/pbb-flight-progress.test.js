import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb');

async function setup(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 // 2026-12-04 11:00 Pacific: Dec 1-3 are past days, Dec 4 is today.
 const clock={now:new Date('2026-12-04T19:00:00Z')};
 const people=[{id:'d',name:'Manager',position:'Business Manager',station:'LAX',account:'NH',pbbId:'Pd',pbbExpiry:'2027-12-31'}];
 const app=express();app.use(express.json());
 const service=registerHasPbb(app,{store:{db,now:()=>clock.now},employees:{db,get:()=>({accounts:people,employees:people})},profiles:{status(){},linked:u=>people.find(p=>p.id===u.uid)},authenticate:async req=>({uid:req.headers['x-test-user'],email:req.headers['x-test-user']+'@example.com'}),sendProblemEmail:async()=>{}});t.after(()=>service.close());
 const days=[1,2,3,4,5,6,7];db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify({revision:1,pairs:[{id:'p',station:'LAX',account:'NH',inbound:{flightNo:'NH106',days,standardTime:'17:50',daylightTime:'18:50'},outbound:{flightNo:'NH105',days,standardTime:'00:10',daylightTime:'01:10'}}]}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port+'/has-pbb-api';
 const call=async path=>{const r=await fetch(base+path,{headers:{'x-test-user':'d'}});return {status:r.status,body:await r.json().catch(()=>null)};};
 let n=0;const add=(date,movement,flightNo,signatures,completedAt=null)=>{const id='r'+(++n);db.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run(id,'LAX','NH',date,flightNo,'L'+n,JSON.stringify({id,station:'LAX',account:'NH',date,type:movement,movement,flightNo,gate:'134',bridge:'L'+n,signatures,completedAt}));};
 return {call,add};
}

test('flight completion counts each scheduled day per flight as completed, Spotter only, Driver only or not done',async t=>{
 const {call,add}=await setup(t);
 const sig=at=>({name:'X',at});
 add('2026-12-01','arrival','NH106',{driver:sig('2026-12-01T02:00:00Z'),spotter:sig('2026-12-01T02:00:00Z')},'2026-12-01T02:00:00Z');
 add('2026-12-02','arrival','NH106',{spotter:sig('2026-12-02T02:00:00Z'),driver:sig('2026-12-02T02:00:00Z')});
 add('2026-12-03','departure','NH105',{driver:sig('2026-12-03T08:00:00Z')});
 // Automatic OPS arrival Spotter does not count as a Spotter part.
 add('2026-12-03','arrival','NH106',{spotter:{...sig('2026-12-03T02:00:00Z'),source:'configured-ops-arrival'}});
 const d=await call('/dashboard?start=2026-12-01&end=2026-12-10');
 assert.equal(d.status,200,JSON.stringify(d.body));
 const by=Object.fromEntries(d.body.flightProgress.map(f=>[f.flightNo,f]));
 // Today (Dec 4) has no checklist started, so only Dec 1-3 count.
 assert.deepEqual({e:by.NH106.expected,c:by.NH106.completed,sp:by.NH106.spotterOnly,dr:by.NH106.driverOnly,open:by.NH106.notDone},{e:3,c:1,sp:1,dr:0,open:['2026-12-03']});
 assert.deepEqual({e:by.NH105.expected,c:by.NH105.completed,sp:by.NH105.spotterOnly,dr:by.NH105.driverOnly,open:by.NH105.notDone},{e:3,c:0,sp:0,dr:1,open:['2026-12-01','2026-12-02']});
 assert.equal(by.NH106.type,'arrival');assert.equal(by.NH106.account,'NH');
});

test('flight completion counts today once that flight has a checklist started',async t=>{
 const {call,add}=await setup(t);
 add('2026-12-04','arrival','NH106',{spotter:{name:'X',at:'2026-12-04T18:00:00Z'}});
 const d=await call('/dashboard?start=2026-12-04&end=2026-12-04');
 const by=Object.fromEntries(d.body.flightProgress.map(f=>[f.flightNo,f]));
 assert.equal(by.NH106.expected,1);assert.equal(by.NH106.spotterOnly,1);
 assert.equal(by.NH105.expected,0);
});
