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

// Flights added for one date.
const add=(call,user,more={})=>call(user,'POST','/dashboard/flight-extra',{station:'LAX',account:'NH',date:'2026-12-03',type:'arrival',flightNo:'nh 6106',time:'13:00',...more});
const seed=(db,id,date,flightNo,more={})=>db.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run(id,'LAX','NH',date,flightNo,'L1',JSON.stringify({id,station:'LAX',account:'NH',date,flightNo,type:'arrival',movement:'arrival',bridge:'L1',signatures:{},owners:{},ready:{},answers:{},evidence:{},createdAt:date+'T18:00:00Z',...more}));

test('an added flight counts on its own date only, and leaves again when removed',async t=>{
 const {call,board}=await setup(t),before=await board();
 const saved=await add(call,'bm');assert.equal(saved.status,200,JSON.stringify(saved.body));assert.equal(saved.body.flightNo,'NH6106');
 const on=await board();
 assert.deepEqual(on.daily.map(d=>[d.expectedArrivals,d.expectedDepartures]),[[1,1],[1,1],[2,1]]);
 assert.equal(on.byScope[0].weeklyArrivals,before.byScope[0].weeklyArrivals);assert.equal(on.accountFlights.length,before.accountFlights.length);
 assert.deepEqual(on.extraFlights.map(f=>[f.date,f.type,f.flightNo,f.time,f.by]),[['2026-12-03','arrival','NH6106','13:00','Person bm']]);
 assert.equal((await add(call,'bm',{remove:true})).status,200);
 const gone=await board();assert.deepEqual(gone.daily,before.daily);assert.deepEqual(gone.extraFlights,[]);
 assert.equal((await add(call,'bm',{remove:true})).status,404);
});

test('a flight outside its weekday can be added, is timed by its own time, and can be cancelled again',async t=>{
 const {call,mark,board,db}=await setup(t);
 assert.equal((await add(call,'bm',{flightNo:'NH6'})).status,200); // NH6 flies Mondays 17:50; 2026-12-03 is a Thursday
 seed(db,'r1','2026-12-03','NH6',{completedAt:'2026-12-03T21:10:00Z'}); // 13:10 in Los Angeles
 const d=await board(),record=d.records.find(r=>r.id==='r1');
 assert.equal(d.daily[2].coveredArrivals,1);assert.equal(record.submitTiming.scheduledTime,'13:00');assert.equal(record.submitTiming.delayMinutes,10);assert.equal(d.daily[2].untimelyCoveredArrivals,0);
 assert.equal((await mark('bm','cancelled',{date:'2026-12-03',flightNo:'NH6'})).status,200);
 assert.equal((await board()).daily[2].expectedArrivals,1);
 assert.equal((await add(call,'bm',{flightNo:'NH6',remove:true})).status,200);
 assert.equal((await add(call,'bm',{flightNo:'NH6'})).status,200);
 const again=await board();assert.equal(again.daily[2].expectedArrivals,2);assert.deepEqual(again.offFlights,[]);
});

test('duplicates, bad input and other people are refused',async t=>{
 const {call}=await setup(t);
 assert.equal((await add(call,'bm',{flightNo:'NH106'})).status,409);
 assert.equal((await add(call,'bm')).status,200);assert.equal((await add(call,'bm')).status,409);
 for(const more of [{flightNo:'NH93D'},{flightNo:''},{time:''},{time:'25:00'},{date:'2026-13-01'},{type:'tow-off'}])assert.equal((await add(call,'bm',{flightNo:'NH7',...more})).status,400,JSON.stringify(more));
 for(const user of ['other','senior','sup','agent','gone','nobody'])assert.equal((await add(call,user,{flightNo:'NH8'})).status,403,user);
 assert.equal((await add(call,'owner',{flightNo:'NH8'})).status,200);
 assert.equal((await add(call,'owner',{account:'ZZ',flightNo:'ZZ8'})).status,404);
});

test('a flight the weekly schedule also operates never counts twice',async t=>{
 const {call,board,db}=await setup(t);
 assert.equal((await add(call,'bm',{flightNo:'NH6'})).status,200);
 const s=JSON.parse(db.prepare('SELECT data FROM has_pbb_schedule').get().data);s.pairs[1].inbound.days=[1,4];db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify(s));
 const d=await board();assert.equal(d.daily[2].expectedArrivals,2);assert.deepEqual(d.extraFlights,[]);
});

test('employees can pick an added flight on its day and the checklist lands on that date',async t=>{
 const {call,mark}=await setup(t);
 const numbers=async()=>(await call('agent','GET','/context')).body.flightSchedule.flatMap(p=>[p.inbound.flightNo,p.outbound.flightNo]).filter(Boolean).sort();
 const weekly=await numbers();
 await add(call,'bm');await add(call,'bm',{date:'2026-12-04',flightNo:'NH9'});
 assert.deepEqual(await numbers(),[...weekly,'NH6106'].sort()); // now is 2026-12-03 11:00; tomorrow's flight is not offered yet
 const made=await call('agent','POST','/records',{role:'spotter',flightNo:'NH6106',movement:'arrival',gate:'134',bridge:'L1'});
 assert.equal(made.status,201,JSON.stringify(made.body));assert.equal(made.body.date,'2026-12-03');
 await mark('bm','cancelled',{date:'2026-12-03',flightNo:'NH6106'});assert.deepEqual(await numbers(),weekly);
});

test('the month calendar in Config returns the same marks, read-only for a Supervisor',async t=>{
 const {call,mark}=await setup(t);await mark('bm','cancelled');await add(call,'bm',{date:'2026-12-31'});
 const month=user=>call(user,'GET','/dashboard/flight-days?station=LAX&account=NH&month=2026-12');
 const bm=(await month('bm')).body;assert.equal(bm.canMarkFlights,true);assert.deepEqual([bm.accountFlights.length,bm.offFlights.length,bm.extraFlights.length],[4,1,1]);
 const sup=await month('sup');assert.equal(sup.status,200);assert.equal(sup.body.canMarkFlights,false);
 assert.equal((await month('agent')).status,403);assert.equal((await month('other')).status,403);
 assert.equal((await call('bm','GET','/dashboard/flight-days?station=LAX&account=NH&month=2026-99')).status,400);
});

test('the aircraft of one flight can be changed for one day and goes back to the usual type',async t=>{
 const {call,board,db}=await setup(t);
 const s=JSON.parse(db.prepare('SELECT data FROM has_pbb_schedule').get().data);for(const p of s.pairs)if(p.inbound.flightNo==='NH106')p.inbound.aircraftType='B787-9';db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify(s));
 const change=(user,aircraftType,more={})=>call(user,'POST','/dashboard/flight-aircraft',{station:'LAX',account:'NH',date:'2026-12-02',type:'arrival',flightNo:'NH106',aircraftType,...more});
 const before=await board(),types=async()=>(await board()).dayAircraft.map(f=>[f.date,f.flightNo,f.aircraftType]);
 assert.equal((await change('bm','b777-300er')).status,200);assert.deepEqual(await types(),[['2026-12-02','NH106','B777-300ER']]);
 const after=await board();assert.deepEqual(after.daily,before.daily);assert.deepEqual(after.accountFlights,before.accountFlights);
 assert.equal((await change('bm','B787-9')).body.aircraftType,null);assert.deepEqual(await types(),[]);
 await change('bm','A380-800');await change('bm','');assert.deepEqual(await types(),[]);
 for(const user of ['other','senior','sup','agent'])assert.equal((await change(user,'A380-800')).status,403,user);
 assert.equal((await change('bm','A380-800',{flightNo:'NH999'})).status,404);assert.equal((await change('bm','<b>')).status,400);
});

test('an added flight keeps the chosen aircraft until it is removed',async t=>{
 const {call,board}=await setup(t);
 assert.equal((await add(call,'bm',{aircraftType:'B787-9'})).body.aircraftType,'B787-9');
 const month=(await call('bm','GET','/dashboard/flight-days?station=LAX&account=NH&month=2026-12')).body;
 assert.deepEqual(month.dayAircraft.map(f=>f.aircraftType),['B787-9']);assert.ok(month.aircraftTypes.includes('A350-900'));
 await add(call,'bm',{remove:true});assert.deepEqual((await board()).dayAircraft,[]);
});
