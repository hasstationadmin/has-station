import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb');
const DAY='2026-12-02';

async function setup(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 const person=(id,position,account)=>({id,name:'Person '+id,position,station:'LAX',account});
 const people=[person('br','Business Manager','BR'),person('ci','Business Manager','CI'),person('ops','Supervisor','OPS'),person('opsagent','Agent','OPS'),person('lake','Business Manager','MU')];
 const app=express();app.use(express.json());
 const service=registerHasPbb(app,{store:{db,now:()=>new Date('2026-12-03T19:00:00Z')},employees:{db,get:()=>({accounts:people,employees:people})},profiles:{status(){},linked:u=>people.find(p=>p.id===u.uid)},authenticate:async req=>{const id=req.headers['x-test-user'];return {uid:id,email:{lake:'lake@mu.com',owner:'lax@mu.com'}[id]||id+'@example.com'};},buildPdf:async()=>Buffer.from('%PDF'),sendProblemEmail:async()=>{}});t.after(()=>service.close());
 const days=[1,2,3,4,5,6,7],leg=(flightNo,time)=>({flightNo,days,standardTime:time,daylightTime:time}),pair=(id,account,a,b)=>({id,station:'LAX',account,inbound:leg(...a),outbound:leg(...b)});
 db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify({revision:1,pairs:[pair('b','BR',['BR12','15:20'],['BR11','22:35']),pair('c','CI',['CI8','19:25'],['CI7','22:40']),pair('q1','QF',['QF11','06:00'],['QF12','20:25']),pair('q2','QF',['QF93','18:05'],['QF94','22:50'])]}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const raw=(user,method,path,body)=>fetch('http://127.0.0.1:'+server.address().port+'/has-pbb-api'+path,{method,headers:{'Content-Type':'application/json','x-test-user':user},body:body&&JSON.stringify(body)});
 const call=async(...args)=>{const r=await raw(...args);return {status:r.status,body:await r.json().catch(()=>null)};};
 const sign=(name,at)=>({employeeId:name,name:'Person '+name,at});
 const seed=(id,account,flightNo,type,signatures,more={})=>db.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run(id,'LAX',account,DAY,flightNo,'L1',JSON.stringify({id,station:'LAX',account,date:DAY,flightNo,type,movement:type,bridge:'L1',gate:'B1',signatures,owners:{},ready:{},answers:{},evidence:{},delivery:{status:'ready'},createdAt:DAY+'T18:00:00Z',...more}));
 const rules=(list,user='lake',revision=0)=>call(user,'POST','/dashboard/ops-duty',{revision,rules:list});
 const board=async(user,query='')=>{const r=await call(user,'GET',`/dashboard?start=${DAY}&end=${DAY}${query}`);assert.equal(r.status,200,JSON.stringify(r.body));return r.body;};
 const all=(account,type,role,flights=null)=>({account,type,role,flights});
 const LAKE=[all('BR','arrival','driver'),all('BR','departure','driver'),all('CI','arrival','driver'),all('CI','arrival','spotter'),all('CI','departure','driver'),all('QF','arrival','driver',['QF93']),all('QF','departure','driver',['QF12','QF94'])];
 return {db,call,raw,seed,sign,rules,board,LAKE};
}
const lax='&qa=1&station=LAX',scope=(d,account)=>d.byScope.find(s=>s.account===account);

test('only LAKE can read or change the OPS duties',async t=>{
 const {call,rules,LAKE}=await setup(t);
 for(const user of ['ops','br','owner']){assert.equal((await rules(LAKE,user)).status,403,user);assert.equal((await call(user,'GET','/dashboard/ops-duty')).status,403,user);}
 const saved=await rules(LAKE);assert.equal(saved.status,200,JSON.stringify(saved.body));assert.equal(saved.body.revision,1);
 assert.equal((await rules(LAKE)).status,409);
 for(const bad of [[{account:'XX',type:'arrival',role:'driver',flights:null}],[{account:'BR',type:'tow-off',role:'driver',flights:null}],[{account:'BR',type:'arrival',role:'driver',flights:[]}],[LAKE[0],LAKE[0]]])assert.equal((await rules(bad,'lake',1)).status,400);
});

test('the airline keeps only its own role and LAX/OPS gets the other one',async t=>{
 const {seed,sign,rules,board,LAKE}=await setup(t);
 seed('r1','BR','BR12','arrival',{spotter:sign('br',DAY+'T23:20:00Z')});      // BR did its part, OPS did not
 seed('r2','BR','BR11','departure',{driver:sign('opsagent','2026-12-03T06:30:00Z')}); // the other way round
 const before=await board('br');assert.equal(before.daily[0].coveredFlights,0);assert.equal(before.daily[0].partialFlights,2);
 await rules(LAKE);
 const br=await board('br');
 assert.deepEqual([br.daily[0].expectedArrivals,br.daily[0].coveredArrivals,br.daily[0].expectedDepartures,br.daily[0].coveredDepartures],[1,1,1,0]);
 assert.equal(br.daily[0].partialFlights,0);
 const r1=br.records.find(r=>r.id==='r1');assert.deepEqual(r1.otherRoles,{driver:'LAX/OPS'});assert.equal(r1.pdfPart,'spotter');assert.deepEqual(r1.operators,{spotter:'Person br'});
 const ops=scope(await board('lake',lax),'OPS');assert.equal(ops.expectedFlights,7);assert.equal(ops.coveredDepartures,1);assert.equal(ops.coveredArrivals,0);
});

test('a flight that OPS does completely leaves the airline account',async t=>{
 const {seed,sign,rules,board,LAKE}=await setup(t);
 seed('r1','CI','CI8','arrival',{driver:sign('opsagent','2026-12-03T03:20:00Z')});
 await rules(LAKE);
 const ci=await board('ci');assert.equal(ci.daily[0].expectedArrivals,0);assert.equal(ci.daily[0].expectedDepartures,1);assert.deepEqual(ci.records,[]);
 assert.deepEqual(ci.opsFlights,[{type:'arrival',flightNo:'CI8'}]);assert.deepEqual(ci.accountFlights.map(f=>f.flightNo),['CI7']);
 assert.equal(scope(await board('lake',lax),'OPS').driverPartialFlights,1); // both roles are OPS here, so Driver alone is partial
});

test('station totals count every flight once and stay as before',async t=>{
 const {seed,sign,rules,board,LAKE}=await setup(t);
 seed('r1','BR','BR12','arrival',{spotter:sign('br',DAY+'T23:20:00Z'),driver:sign('opsagent',DAY+'T23:25:00Z')},{completedAt:DAY+'T23:25:00Z'});
 seed('r2','BR','BR11','departure',{spotter:sign('br','2026-12-03T06:30:00Z')});
 const before=await board('lake',lax),company=await board('lake','&qa=1');await rules(LAKE);const after=await board('lake',lax);
 assert.deepEqual(after.daily,before.daily);assert.equal(after.flightScopes.reduce((n,s)=>n+s.expectedFlights,0),8);
 assert.equal(before.flightScopes,undefined);
 assert.deepEqual((await board('lake','&qa=1')).daily,company.daily);
 assert.equal(scope(after,'BR').coveredFlights,2);
});

test('selected flights only: the morning QF flight stays with QF',async t=>{
 const {rules,board,LAKE}=await setup(t);await rules(LAKE);
 const ops=await board('lake',lax+'&account=OPS');
 assert.deepEqual(ops.accountFlights.filter(f=>f.account==='QF').map(f=>f.flightNo),['QF12','QF93','QF94']);
 assert.equal(ops.canMarkFlights,false);assert.equal(ops.canEditFlights,false);
 assert.equal(scope(await board('lake',lax),'QF').expectedFlights,4);
});

test('OPS managers see the OPS part, their other work uncounted, and can open its PDF',async t=>{
 const {seed,sign,rules,board,raw,LAKE}=await setup(t);
 seed('r1','BR','BR12','arrival',{driver:sign('opsagent',DAY+'T23:20:00Z')});
 seed('r2','QF','QF11','arrival',{spotter:sign('opsagent',DAY+'T14:00:00Z')});
 seed('r3','BR','BR11','departure',{spotter:sign('br','2026-12-03T06:30:00Z')});
 assert.equal((await board('ops')).opsTeam,true);
 await rules(LAKE);const d=await board('ops');
 assert.deepEqual([d.station,d.account,d.opsTeam,d.canManageOpsDuty],['LAX','OPS',false,false]);
 assert.equal(d.daily[0].expectedFlights,7);assert.equal(d.daily[0].coveredFlights,1);
 assert.deepEqual(d.records.map(r=>[r.id,!!r.outsideDuty]).sort(),[['r1',false],['r2',true],['r3',false]]);
 for(const id of ['r1','r2','r3'])assert.equal((await raw('ops','GET',`/dashboard/records/${id}/pdf`)).status,200,id);
});

test('cancelled and added flights follow the duty',async t=>{
 const {call,rules,board,LAKE}=await setup(t);await rules(LAKE);
 const at={station:'LAX',account:'BR',date:DAY,type:'arrival'};
 assert.equal((await call('br','POST','/dashboard/flight-off',{...at,flightNo:'BR12',reason:'cancelled'})).status,200);
 assert.equal((await call('br','POST','/dashboard/flight-extra',{...at,flightNo:'BR912',time:'12:00'})).status,200);
 const ops=await board('ops');assert.equal(ops.daily[0].expectedArrivals,3);
 assert.deepEqual(ops.offFlights.map(f=>[f.account,f.airline,f.flightNo]),[['OPS','BR','BR12']]);assert.deepEqual(ops.extraFlights.map(f=>f.flightNo),['BR912']);
});

test('the first duties show the OPS box again; untimely looks only at the own signature',async t=>{
 const {db,call,seed,sign,rules,board,LAKE}=await setup(t);
 await call('lake','POST','/dashboard/qa-accounts',{revision:0,hidden:[{station:'LAX',account:'OPS'}]});
 assert.equal(scope(await board('lake',lax),'OPS'),undefined);
 seed('r1','BR','BR12','arrival',{spotter:sign('br',DAY+'T23:20:00Z'),driver:sign('opsagent','2026-12-03T09:00:00Z')},{completedAt:'2026-12-03T09:00:00Z'});
 await rules(LAKE);const d=await board('lake',lax);
 assert.equal(scope(d,'OPS').untimelyCovered,1);assert.equal(scope(d,'BR').untimelyCovered,0);
 assert.equal((await rules([],'lake',1)).status,200);assert.equal((await board('br')).daily[0].untimelyCoveredArrivals,1);
});

test('Spotter only shows beside flights that OPS completes with a Driver alone',async t=>{
 const {seed,sign,rules,board,LAKE}=await setup(t);
 seed('r1','BR','BR12','arrival',{driver:sign('opsagent','2026-12-02T23:25:00Z')}); // complete for OPS, without a Spotter signature
 seed('r2','CI','CI8','arrival',{spotter:sign('opsagent','2026-12-03T03:20:00Z')}); // both roles are OPS here, so partial
 await rules(LAKE);
 const day=(await board('ops')).daily[0];
 assert.equal(day.coveredArrivals,1);assert.equal(day.spotterArrivals-day.coveredArrivals,1);assert.equal(day.driverArrivals-day.coveredArrivals,0);
 assert.equal(day.spotterPartialFlights,1);
 assert.deepEqual(scope(await board('lake',lax),'OPS').days[0].slice(0,4),[3,1,1,0]);
});
