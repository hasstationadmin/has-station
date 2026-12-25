import {createRequire} from 'node:module';
import test from 'node:test';import assert from 'node:assert/strict';import Database from 'better-sqlite3';import express from 'express';
const require=createRequire(import.meta.url),{registerHasPbb}=require('../migration-runtime/has/server/hasPbb');
test('Supervisor and every higher station title change flights of their own account only',async t=>{
 const db=new Database(':memory:');t.after(()=>db.close());
 let person={id:'p',name:'P',position:'Agent',station:'LAX',account:'BR'};
 const accounts=['BR','CI','OPS'].map(account=>({station:'LAX',account}));
 const app=express();app.use(express.json());const service=registerHasPbb(app,{store:{db,now:()=>new Date('2026-12-24T20:00Z')},employees:{db,get:()=>({accounts,employees:[person]})},profiles:{status(){},linked:()=>person},authenticate:async()=>({uid:'p',email:'p@example.com'}),sendProblemEmail:async()=>{}});t.after(()=>service.close());
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const pair=(account,arrival,departure)=>({id:account,station:'LAX',account,inbound:{flightNo:arrival,days:[4],time:'0700',aircraftType:'B777-300ER'},outbound:{flightNo:departure,days:[4],time:'1040',aircraftType:'B777-300ER'}});
 db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify({revision:1,pairs:[pair('BR','BR6','BR5'),pair('CI','CI8','CI7')]}));
 const post=async(path,body)=>(await fetch('http://127.0.0.1:'+server.address().port+'/has-pbb-api/dashboard/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({station:'LAX',date:'2026-12-24',type:'arrival',...body})})).status;
 const changes=(account,flightNo)=>Promise.all([post('flight-off',{account,flightNo,reason:'direct'}),post('flight-aircraft',{account,flightNo,aircraftType:'A350-900'})]);
 for(const position of ['Supervisor','Senior Supervisor','Duty Manager','Business Manager','Manager']){
  person={...person,position};
  assert.deepEqual(await changes('BR','BR6'),[200,200],position);assert.deepEqual(await changes('CI','CI8'),[403,403],position+' at another account');
  if(['Supervisor','Business Manager'].includes(position)){const days=await fetch('http://127.0.0.1:'+server.address().port+'/has-pbb-api/dashboard/flight-days?station=LAX&account=BR&month=2026-12').then(r=>r.json());assert.equal(days.canMarkFlights,true,position);}
 }
 // Airport and General Managers cover every account of their station.
 for(const position of ['Airport Manager','General Manager']){person={...person,position};assert.deepEqual(await changes('BR','BR6'),[200,200],position);assert.deepEqual(await changes('CI','CI8'),[200,200],position);}
 assert.equal(await post('flight-extra',{account:'BR',flightNo:'BR8',time:'0900'}),200);
 for(const position of ['Agent','CSA','Lead','Accounting','']){person={...person,position};assert.deepEqual(await changes('BR','BR6'),[403,403],position);assert.equal(await post('flight-extra',{account:'BR',flightNo:'BR10',time:'0900'}),403,position);}
 person={...person,position:'Supervisor',accountDisabled:true};assert.deepEqual(await changes('BR','BR6'),[403,403]);
 person={id:'p',name:'P',position:'Supervisor',station:'LAX',account:'OPS'};assert.deepEqual(await changes('BR','BR6'),[403,403],'LAX/OPS Supervisor');
 person={...person,position:'Business Manager'};assert.deepEqual(await changes('BR','BR6'),[200,200],'LAX/OPS Business Manager');
});
