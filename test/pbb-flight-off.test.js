import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb');

async function setup(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 const person=(id,position,account='NH')=>({id,name:'Person '+id,position,station:'LAX',account});
 const people=[person('bm','Business Manager'),person('other','Business Manager','VS'),person('senior','Senior Supervisor'),person('sup','Supervisor'),person('agent','Agent'),{...person('gone','Business Manager'),accountDisabled:true}];
 const app=express();app.use(express.json());
 const service=registerHasPbb(app,{store:{db,now:()=>new Date('2026-12-03T19:00:00Z')},employees:{db,get:()=>({accounts:people,employees:people})},profiles:{status(){},linked:u=>people.find(p=>p.id===u.uid)},authenticate:async req=>{const id=req.headers['x-test-user'];return {uid:id,email:id==='owner'?'lake@mu.com':id+'@example.com'};},sendProblemEmail:async()=>{}});t.after(()=>service.close());
 const days=[1,2,3,4,5,6,7],pair=(id,a,b,on=days)=>({id,station:'LAX',account:'NH',inbound:{flightNo:a,days:on,standardTime:'17:50',daylightTime:'18:50'},outbound:{flightNo:b,days:on,standardTime:'10:10',daylightTime:'11:10'}});
 db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify({revision:1,pairs:[pair('p','NH106','NH105'),pair('q','NH6','NH5',[1])]}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const call=async(user,method,path,body)=>{const r=await fetch('http://127.0.0.1:'+server.address().port+'/has-pbb-api'+path,{method,headers:{'Content-Type':'application/json','x-test-user':user},body:body&&JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null)};};
 const mark=(user,reason,more={})=>call(user,'POST','/dashboard/flight-off',{station:'LAX',account:'NH',date:'2026-12-02',type:'arrival',flightNo:'NH106',reason,...more});
 const board=async()=>{const r=await call('bm','GET','/dashboard?start=2026-12-01&end=2026-12-03');assert.equal(r.status,200,JSON.stringify(r.body));return r.body;};
 return {call,mark,board,db};
}

test('a flight taken out leaves only its own date and direction, and can be put back',async t=>{
 const {mark,board}=await setup(t);
 const before=await board();assert.deepEqual(before.daily.map(d=>d.expectedFlights),[2,2,2]);assert.deepEqual(before.offFlights,[]);assert.equal(before.canMarkFlights,true);
 assert.equal((await mark('bm','cancelled')).status,200);
 const off=await board();
 assert.deepEqual(off.daily.map(d=>[d.expectedArrivals,d.expectedDepartures]),[[1,1],[0,1],[1,1]]);
 assert.equal(off.byScope[0].expectedFlights,5);assert.deepEqual(off.byScope[0].days[1],[0,0,0,0,1,0,0,0]);
 assert.deepEqual(off.offFlights.map(f=>[f.date,f.type,f.flightNo,f.reason,f.by]),[['2026-12-02','arrival','NH106','cancelled','Person bm']]);
 assert.equal((await mark('bm','none')).body.reason,'none');
 assert.equal((await mark('bm',null)).status,200);
 const back=await board();assert.deepEqual(back.daily,before.daily);assert.deepEqual(back.offFlights,[]);
});

test('a completed checklist of a removed flight is not counted as covered',async t=>{
 const {mark,board,db}=await setup(t);
 const r={id:'r1',station:'LAX',account:'NH',date:'2026-12-02',flightNo:'NH106',type:'arrival',movement:'arrival',bridge:'L1',signatures:{},owners:{},ready:{},answers:{},evidence:{},createdAt:'2026-12-02T18:00:00Z',completedAt:'2026-12-02T18:10:00Z'};
 db.prepare("INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES('r1','LAX','NH','2026-12-02','NH106','L1',?)").run(JSON.stringify(r));
 assert.equal((await board()).daily[1].coveredFlights,1);
 await mark('bm','none');const day=(await board()).daily[1];assert.equal(day.coveredFlights,0);assert.equal(day.expectedArrivals,0);
});

test('upcoming days in the month can be marked ahead and are listed',async t=>{
 const {mark,board}=await setup(t);
 assert.equal((await mark('bm','none',{date:'2026-12-29'})).status,200);
 const d=await board();assert.deepEqual(d.offFlights.map(f=>f.date),['2026-12-29']);assert.equal(d.byScope[0].expectedFlights,6);
});

test('only the Business Manager of the account and administrators may change it',async t=>{
 const {mark}=await setup(t);
 for(const user of ['other','senior','sup','agent','gone','nobody'])assert.equal((await mark(user,'none')).status,403,user);
 assert.equal((await mark('owner','none')).status,200);
});

test('unscheduled flights, bad dates and unknown reasons are rejected',async t=>{
 const {mark}=await setup(t);
 assert.equal((await mark('bm','none',{flightNo:'NH6'})).status,404);
 assert.equal((await mark('bm','none',{flightNo:'NH105'})).status,404);
 assert.equal((await mark('bm','weather')).status,400);
 assert.equal((await mark('bm','none',{date:'2026-13-40'})).status,400);
 assert.equal((await mark('bm','none',{type:'tow-off'})).status,400);
});
