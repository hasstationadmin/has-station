import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb');

test('two-hour cleanup removes unsigned checklists and keeps those signed by a Driver or a Spotter',async t=>{
 const db=new Database(':memory:');t.after(()=>db.close());
 const clock={now:new Date('2026-12-21T15:30:00Z')};
 const people=[{id:'a',name:'Person A',position:'Agent',station:'LAX',account:'JX'}];
 const app=express();
 const service=registerHasPbb(app,{store:{db,now:()=>clock.now},employees:{db,get:()=>({accounts:people,employees:people})},profiles:{status(){},linked:()=>people[0]},authenticate:async()=>({uid:'a',email:'a@example.com'}),sendProblemEmail:async()=>{}});t.after(()=>service.close());
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
 const signed={employeeId:'a',name:'Person A',at:'2026-12-21T15:44:00Z'},automatic={...signed,source:'configured-ops-arrival'};
 const add=(id,signatures)=>db.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run(id,'LAX','JX','2026-12-21',id,'L1',JSON.stringify({id,station:'LAX',account:'JX',date:'2026-12-21',flightNo:id,createdAt:'2026-12-21T15:30:00Z',owners:{},signatures,delivery:{}}));
 add('driver',{driver:signed});add('spotter',{spotter:signed});add('unsigned',{});add('automatic',{spotter:automatic});
 const after=async at=>{clock.now=new Date(at);await (await fetch('http://127.0.0.1:'+server.address().port+'/has-pbb-api/context')).text();return db.prepare('SELECT id FROM has_pbb_records ORDER BY id').all().map(r=>r.id);};
 assert.deepEqual(await after('2026-12-21T17:29:00Z'),['automatic','driver','spotter','unsigned']);
 assert.deepEqual(await after('2026-12-21T17:31:00Z'),['driver','spotter']);
});
