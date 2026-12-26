import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb');

async function setup(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 const clock={now:new Date('2026-12-03T19:00:00Z')};
 const people=['a','b','c','d'].map(id=>({id,name:'Person '+id.toUpperCase(),position:id==='d'?'Business Manager':'Agent',station:'LAX',account:'NH',pbbId:'P'+id,pbbExpiry:'2027-12-31'}));
 const app=express();app.use(express.json());
 const service=registerHasPbb(app,{store:{db,now:()=>clock.now},employees:{db,get:()=>({accounts:people,employees:people})},profiles:{status(){},linked:u=>people.find(p=>p.id===u.uid)},authenticate:async req=>({uid:req.headers['x-test-user'],email:req.headers['x-test-user']+'@example.com'}),sendProblemEmail:async()=>{}});t.after(()=>service.close());
 const days=[1,2,3,4,5,6,7];db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify({revision:1,pairs:[{id:'p',station:'LAX',account:'NH',inbound:{flightNo:'NH106',days,standardTime:'17:50',daylightTime:'18:50'},outbound:{flightNo:'NH105',days,standardTime:'00:10',daylightTime:'01:10'}}]}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port+'/has-pbb-api';
 const call=async(user,method,path,body)=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json','x-test-user':user},body:body&&JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null)};};
 const open=(user,role)=>call(user,'POST','/records',{role,flightNo:'NH106',movement:'arrival',gate:'134',bridge:'L2'});
 return {call,open,db};
}

test('dashboard names a Spotter who is Ready but has not signed',async t=>{
 const {call,open,db}=await setup(t);
 const rec=(await open('a','spotter')).body;
 const row=db.prepare('SELECT data FROM has_pbb_records WHERE id=?').get(rec.id),r=JSON.parse(row.data);r.ready.spotter=true;db.prepare('UPDATE has_pbb_records SET data=? WHERE id=?').run(JSON.stringify(r),rec.id);
 const d=await call('d','GET','/dashboard?start=2026-12-03&end=2026-12-03');
 assert.equal(d.status,200,JSON.stringify(d.body));
 const shown=d.body.records.find(x=>x.id===rec.id);
 assert.deepEqual(shown.operators,{});
 assert.deepEqual(shown.pendingOperators,{spotter:{name:'Person A',ready:true}});
});

test('Tow Off and Tow In checklists are listed but no flight count or rate includes them',async t=>{
 const {call,open,db}=await setup(t);
 const id=(await open('a','spotter')).body.id,first=JSON.parse(db.prepare('SELECT data FROM has_pbb_records WHERE id=?').get(id).data);
 const at='2026-12-03T18:00:00Z',sign=name=>({name,at}),put=db.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)');
 db.prepare('UPDATE has_pbb_records SET data=? WHERE id=?').run(JSON.stringify({...first,completedAt:at,signatures:{driver:sign('A'),spotter:sign('B')}}),id);
 const tow=(key,movement,flightNo,extra)=>put.run(key,'LAX','NH','2026-12-03',flightNo+'|'+movement,'L2',JSON.stringify({...first,id:key,movement,type:movement==='tow-off'?'departure':'arrival',flightNo,...extra}));
 tow('t1','tow-off','NH106',{completedAt:at,signatures:{driver:sign('A'),spotter:sign('B')}});
 tow('t2','tow-in','NH105',{signatures:{driver:sign('A')}});
 const {body}=await call('d','GET','/dashboard?start=2026-12-03&end=2026-12-03'),day=body.daily[0];
 assert.deepEqual([day.expectedFlights,day.expectedArrivals,day.expectedDepartures],[2,1,1]);
 assert.deepEqual([day.coveredFlights,day.coveredArrivals,day.submittedArrivals,day.submittedFlights],[1,1,1,1]);
 assert.deepEqual([day.driverDepartures,day.partialFlights],[0,0]);
 assert.deepEqual(body.byScope.find(s=>s.account==='NH').days[0],[1,1,0,0,1,0,0,0]);
 assert.equal(body.records.length,3);
});
