import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url);
const {createConfigFlightSync}=require('../migration-runtime/has/server/hasReportFlightConfig');
const {template}=require('../migration-runtime/has/server/hasReports');
const {createFlightTimeWriter}=require('../migration-runtime/has/server/hasPbbReportTime');
const scope={station:'LAX',account:'MU'},key=s=>JSON.stringify([s.station,s.account]);
function fixture(){
 const db=new Database(':memory:');
 db.exec('CREATE TABLE has_reports(scope TEXT,kind TEXT,month TEXT,data TEXT,PRIMARY KEY(scope,kind,month));CREATE TABLE has_pbb_schedule(singleton INTEGER,data TEXT);CREATE TABLE has_pbb_records(station TEXT,account TEXT,date TEXT,data TEXT)');
 const pairs=[{...scope,inbound:{flightNo:'MU583',days:[1,2,3,4,5,6,7]},outbound:{flightNo:'MU586',days:[1,2,3,4,5,6,7]}}];
 db.prepare('INSERT INTO has_pbb_schedule VALUES(1,?)').run(JSON.stringify({pairs}));
 const read=(s,k,m)=>JSON.parse(db.prepare('SELECT data FROM has_reports WHERE scope=? AND kind=? AND month=?').get(key(s),k,m)?.data||'{"revision":0,"values":{}}');
 const put=data=>db.prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(scope),'da','2026-11',JSON.stringify(data));
 const options={pbbDatabase:db,database:()=>db,read,key,template,live:{publish(){}}};
 return {db,read,put,pairs,options,sync:createConfigFlightSync(options)};
}
test('config fills arrival then departure, signed times only, and repeat opening is idempotent',async()=>{
 const f=fixture();try{
  const record={...scope,id:'a',date:'2026-11-01',flightNo:'MU583',type:'arrival',blockTime:'08:04',signatures:{driver:{at:'2026-11-01T18:00:00Z',name:'Driver'}}};
  const add=r=>f.db.prepare('INSERT INTO has_pbb_records VALUES(?,?,?,?)').run(r.station,r.account,r.date,JSON.stringify(r));
  add(record);add({...record,account:'CZ',blockTime:'09:00'});add({...record,type:'departure',flightNo:'MU586',blockTime:'11:21'});
  await f.sync(scope,'2026-11');let saved=f.read(scope,'da','2026-11');
  assert.equal(saved.values.C6,'MU583');assert.equal(saved.values.C7,'MU586');assert.equal(saved.values.F6,'08:04');assert.equal(saved.values.H7,'11:21');
  assert.equal(Object.keys(saved.values).filter(a=>/^C\d+$/.test(a)).length,60);/* # flights (L) is computed from departures with PAX CNT, so the sync leaves it empty */assert.equal(Object.keys(saved.values).filter(a=>/^L\d+$/.test(a)).length,0);assert.equal(saved.values.E6,undefined);assert.equal(saved.values.G7,undefined);assert.equal(saved.values.D6,undefined);
  await f.sync(scope,'2026-11');assert.deepEqual(f.read(scope,'da','2026-11'),saved);
  await f.sync({...scope,account:'CZ'},'2026-11');assert.equal(f.read({...scope,account:'CZ'},'da','2026-11').revision,0);
 }finally{f.db.close();}
});
test('prewritten rows and manual times stay intact; weekday config and inserted rows are respected',async()=>{
 const f=fixture();try{
  f.pairs[0].inbound.days=[7];f.pairs[0].outbound.days=[7];
  f.db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify({pairs:f.pairs}));
  f.put({revision:2,layoutRevision:1,extraRows:{1:1},values:{C8:' MU583 ',F8:'07:50',C10:'MU586',H10:'11:30',J8:'Keep note',D8:'777-300',E8:'10:05'}});
  await f.sync(scope,'2026-11');const s=f.read(scope,'da','2026-11');
  assert.equal(s.values.C6,undefined);assert.equal(s.values.C7,undefined);assert.equal(s.values.C8,' MU583 ');assert.equal(s.values.F8,'07:50');assert.equal(s.values.H10,'11:30');assert.equal(s.values.J8,'Keep note');assert.equal(s.values.E8,'10:05');assert.equal(s.values.C11,undefined);
  assert.equal(s.layoutRevision,1);
 }finally{f.db.close();}
});
test('full day expands without overwriting data and writer syncs by movement type with STA/STD blank',async()=>{
 const f=fixture();try{
  f.put({revision:1,values:{C6:'OLD1',C7:'OLD2',C8:'OLD3',C9:'OLD4',C10:'OLD5',J11:'Next day'},formats:{J11:{bold:true}}});
  await f.sync(scope,'2026-11');const saved=f.read(scope,'da','2026-11');
  assert.equal(saved.extraRows[1],2);assert.equal(saved.values.C11,'MU583');assert.equal(saved.values.C12,'MU586');assert.equal(saved.values.J13,'Next day');assert.deepEqual(saved.formats.J13,{bold:true});
  const writer=createFlightTimeWriter({...f.options,ensureFlights:f.sync});
  const r={...scope,id:'new',date:'2026-11-01',flightNo:'MU586',type:'departure',blockTime:'11:21',signatures:{driver:{name:'Driver',at:'2026-11-01T18:00:00Z'}}};
  assert.equal((await writer(r)).cell,'H12');assert.equal(f.read(scope,'da','2026-11').values.H12,'11:21');
  const revision=f.read(scope,'da','2026-11').revision;await writer(r);assert.equal(f.read(scope,'da','2026-11').revision,revision);
 }finally{f.db.close();}
});
test('DA API returns persisted configured rows and concurrent openings do not duplicate flights',async()=>{
 const f=fixture(),employee={id:'sup',name:'Supervisor',position:'Supervisor',...scope,reportAdmin:true};
 const reportDb=new Database(':memory:');
 const app=express(),reports=require('../migration-runtime/has/server/hasReports').registerHasReports(app,{employees:{db:reportDb,get:()=>({accounts:[scope],employees:[employee]})},profiles:{linked:()=>employee},authenticate:async()=>({email:'lake@mu.com'}),reportDb,pbbDb:f.db});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 try{
  const url='http://127.0.0.1:'+server.address().port+'/has-report-api/da/2026-11';
  const responses=await Promise.all([fetch(url),fetch(url)]);
  for(const response of responses){assert.equal(response.status,200);const data=await response.json();assert.equal(data.cells.C6.value,'MU583');assert.equal(data.cells.C7.value,'MU586');assert.equal(data.cells.E6.value,'');assert.equal(data.cells.G7.value,'');assert.equal(data.revision,1);}
  const response=await fetch(url);assert.equal((await response.json()).revision,1);
 }finally{reports.close();await new Promise(resolve=>server.close(resolve));reportDb.close();f.db.close();}
});
