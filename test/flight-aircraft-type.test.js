import {createRequire} from 'node:module';
import test from 'node:test';import assert from 'node:assert/strict';import Database from 'better-sqlite3';import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb');
test('aircraft types round trip per leg, stay scoped, survive older clients and reject invalid values',async t=>{
 const db=new Database(':memory:');t.after(()=>db.close());const person={id:'bm',name:'BM',position:'Business Manager',station:'LAX',account:'MU'};
 const app=express();app.use(express.json());const service=registerHasPbb(app,{store:{db,now:()=>new Date('2026-12-02T20:00Z')},employees:{db,get:()=>({accounts:[person],employees:[person]})},profiles:{status(){},linked:()=>person},authenticate:async()=>({uid:'bm',email:'bm@example.com'}),sendProblemEmail:async()=>{}});t.after(()=>service.close());
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));const base='http://127.0.0.1:'+server.address().port+'/has-pbb-api/dashboard/';
 const foreign={id:'foreign',station:'SFO',account:'CI',inbound:{flightNo:'CI4',days:[1],aircraftType:'B777-300ER'},outbound:{flightNo:'CI3',days:[1],aircraftType:'B777-300ER'}};
 db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify({revision:1,pairs:[foreign]}));
 const pair={id:'own',station:'LAX',account:'MU',inbound:{flightNo:'MU583',days:[1],time:'0905',aircraftType:' b777-300er '},outbound:{flightNo:'MU586',days:[1],time:'1130',aircraftType:' a350-900 / b787-9 '}};
 const config=()=>fetch(base+'config?station=LAX&account=MU').then(r=>r.json());
 const save=(revision,pairs)=>fetch(base+'config?station=LAX&account=MU',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,pairs})});
 let r=await save(1,[pair]);assert.equal(r.status,200,await r.clone().text());let d=await r.json();assert.equal(d.pairs[0].inbound.aircraftType,'B777-300ER');assert.equal(d.pairs[0].outbound.aircraftType,'A350-900 / B787-9');assert.equal((await config()).pairs[0].inbound.aircraftType,'B777-300ER');

 const older=structuredClone(pair);delete older.inbound.aircraftType;delete older.outbound.aircraftType;r=await save(d.revision,[older]);assert.equal(r.status,200);d=await r.json();assert.equal(d.pairs[0].inbound.aircraftType,'B777-300ER');
 older.inbound.aircraftType='';r=await save(d.revision,[older]);assert.equal(r.status,200);d=await r.json();assert.equal(d.pairs[0].inbound.aircraftType,undefined);assert.equal(d.pairs[0].outbound.aircraftType,'A350-900 / B787-9');
 older.outbound.flightNo='MU588';r=await save(d.revision,[older]);assert.equal(r.status,200);d=await r.json();assert.equal(d.pairs[0].outbound.aircraftType,undefined);
 older.inbound.aircraftType='<img src=x>';assert.equal((await save(d.revision,[older])).status,400);older.inbound.aircraftType='A'.repeat(41);assert.equal((await save(d.revision,[older])).status,400);assert.equal((await config()).revision,d.revision);
 const stored=JSON.parse(db.prepare('SELECT data FROM has_pbb_schedule').get().data);assert.equal(stored.pairs.find(r=>r.id==='foreign').inbound.aircraftType,'B777-300ER');
});

