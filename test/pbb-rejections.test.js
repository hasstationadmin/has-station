import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb');

async function setup(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 const clock={now:new Date('2026-12-03T07:51:00Z')};
 const person={id:'e1',name:'Tester',position:'Agent',station:'LAX',account:'NH',pbbId:'1',pbbExpiry:'2027-12-31'};
 const app=express();app.use(express.json());
 const service=registerHasPbb(app,{store:{db,now:()=>clock.now},employees:{db,get:()=>({accounts:[person],employees:[person]})},profiles:{status(){},linked:()=>person},authenticate:async()=>({uid:'e1',email:'e1@example.com'}),sendProblemEmail:async()=>{}});t.after(()=>service.close());
 const days=[1,2,3,4,5,6,7];db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify({revision:1,pairs:[{id:'p',station:'LAX',account:'NH',inbound:{flightNo:'NH106',days,standardTime:'17:50',daylightTime:'18:50'},outbound:{flightNo:'NH105',days,standardTime:'00:10',daylightTime:'01:10'}}]}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port+'/has-pbb-api';
 const call=async(method,path,body)=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null)};};
 return {db,clock,call};
}

test('rejected checklist saves are recorded with their reason; reads are not',async t=>{
 const {db,call}=await setup(t);
 const created=await call('POST','/records',{role:'spotter',flightNo:'NH105',movement:'departure',gate:'134',bridge:'L2'});
 assert.equal(created.status,201);assert.equal(created.body.date,'2026-12-02');
 const rejected=await call('POST','/records/'+created.body.id,{role:'spotter',revision:created.body.revision,action:'answer',itemId:'missing',value:true});
 assert.equal(rejected.status,400);
 await call('GET','/records/00000000-0000-0000-0000-000000000000');
 const rows=db.prepare('SELECT * FROM has_pbb_rejections').all();
 assert.equal(rows.length,1);
 assert.equal(rows[0].status,400);assert.equal(rows[0].error,'Invalid checklist answer');
 assert.equal(rows[0].record_id,created.body.id);assert.equal(rows[0].role,'spotter');assert.equal(rows[0].action,'answer');assert.equal(rows[0].employee_id,'e1');
 assert.match(rows[0].flight,/^NH105 departure 2026-12-02 Gate 134 L2$/);
 const invalid=await call('POST','/records',{role:'spotter',flightNo:'??',gate:'1',bridge:'L9'});
 assert.equal(invalid.status,400);
 assert.equal(db.prepare('SELECT count(*) n FROM has_pbb_rejections').get().n,2);
});

test('an unsigned checklist is never deleted',async t=>{
 const {clock,call}=await setup(t);
 const created=await call('POST','/records',{role:'spotter',flightNo:'NH105',movement:'departure',gate:'134',bridge:'L2'});
 clock.now=new Date(clock.now.getTime()+3*86400000);
 const kept=await call('GET','/records/'+created.body.id);
 assert.equal(kept.status,200);assert.deepEqual(kept.body.signatures,{});
});

test('a backfilled flight has no checklist PDF',async t=>{
 const {db,call}=await setup(t);
 const r={id:'11111111-2222-3333-4444-555555555555',station:'LAX',account:'NH',date:'2026-12-02',flightNo:'NH105',gate:'134',bridge:'L2',type:'departure',movement:'departure',revision:1,createdAt:'2026-12-03T08:00:00Z',updatedAt:'2026-12-03T08:00:00Z',completedAt:'2026-12-03T08:00:00Z',answers:{driver:{},spotter:{}},ready:{},owners:{},signatures:{driver:{employeeId:'d',name:'D',source:'admin-backfill'},spotter:{employeeId:'s',name:'S',source:'admin-backfill'}},delivery:{status:'ready'},backfill:{by:'admin'}};
 db.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run(r.id,r.station,r.account,r.date,'NH105|departure',r.bridge,JSON.stringify(r));
 const pdf=await call('GET','/records/'+r.id+'/pdf');
 assert.equal(pdf.status,404);assert.match(pdf.body.error,/recorded by an administrator/);
});

test('a confirmed gate stays locked for everyone on that flight for 12 hours',async t=>{
 const {clock,call}=await setup(t),start=clock.now.getTime(),locks=async()=>(await call('GET','/context')).body.gateLocks.map(g=>g.flightNo+' '+g.gate);
 assert.equal((await call('POST','/gate',{role:'spotter',flightNo:'NH106',gate:'134'})).status,200);
 clock.now=new Date(start+11*3600000);
 assert.deepEqual(await locks(),['NH106 134']);
 assert.equal((await call('POST','/gate',{role:'spotter',flightNo:'NH106',gate:'150'})).status,409);
 // The departure can leave from another gate, so it is confirmed on its own.
 assert.equal((await call('POST','/gate',{role:'spotter',flightNo:'NH105',gate:'150'})).status,200);
 assert.deepEqual((await locks()).sort(),['NH105 150','NH106 134']);
 // Clear still allows a gate change.
 await call('POST','/gate/clear',{flightNo:'NH105'});
 assert.equal((await call('POST','/gate',{role:'spotter',flightNo:'NH105',gate:'152'})).status,200);
 clock.now=new Date(start+12*3600000+1000);
 assert.deepEqual(await locks(),['NH105 152']);
});
