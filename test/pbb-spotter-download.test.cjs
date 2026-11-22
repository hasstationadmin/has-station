const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'),load=name=>require(path.join(root,'migration-runtime/has/server',name));
const Database=require('better-sqlite3'),express=require('express');
require('node:test')('Spotter-only downloads retain signed work, reflect full completion, enforce expiry and render both operations',async()=>{
 const db=new Database(':memory:'),now=new Date('2026-11-14T20:00:00Z');
 const employee={id:'spotter',name:'Spotter Test',station:'LAX',account:'MU',position:'Business Manager'};
 let built=[];const app=express();app.use(express.json());
 const service=load('hasPbb').registerHasPbb(app,{store:{db,now:()=>now},employees:{get:()=>({accounts:[{station:'LAX',account:'MU'}],employees:[employee]})},profiles:{status(){},linked:()=>employee},authenticate:async()=>({uid:'test',email:'test@example.test'}),buildPdf:async r=>{built.push(r);return Buffer.from(r.pdfScope||'full');},sendProblemEmail:async()=>{}});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));}),url='http://127.0.0.1:'+server.address().port+'/has-pbb-api';
 const r={id:'partial',station:'LAX',account:'MU',date:'2026-11-14',flightNo:'MU586',gate:'132',bridge:'L3',type:'departure',revision:1,createdAt:'2026-11-14T18:00:00Z',answers:{driver:{d1:true},spotter:{d6:true,'d-cables':true}},ready:{spotter:true},owners:{spotter:'spotter'},signatures:{spotter:{name:'Spotter Test',at:'2026-11-14T19:00:00Z',strokes:[[[.1,.1],[.2,.2]]]}},delivery:{status:'pending'}};
 const put=()=>db.prepare('INSERT OR REPLACE INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run(r.id,r.station,r.account,r.date,r.flightNo,r.bridge,JSON.stringify(r));
 try{
  put();if(service.pruneIncomplete)service.pruneIncomplete();assert.ok(db.prepare('SELECT id FROM has_pbb_records').get());
  let res=await fetch(url+'/records/partial/pdf');assert.equal(res.status,200);assert.equal(await res.text(),'spotter');assert.equal(built.at(-1).pdfScope,'spotter');assert.equal(db.prepare('SELECT pdf FROM has_pbb_records').get().pdf,null);
  res=await fetch(url+'/dashboard?start=2026-11-14&end=2026-11-14');assert.equal(res.status,200);let data=await res.json();assert.equal(data.records[0].pdfAvailable,true);assert.equal(data.records[0].spotterSubmittedAt,r.signatures.spotter.at);
  r.signatures.driver={name:'Driver Test',at:now.toISOString(),strokes:[]};r.completedAt=now.toISOString();put();res=await fetch(url+'/records/partial/pdf');assert.equal(res.status,200);assert.equal(await res.text(),'full');assert.equal(built.at(-1).pdfScope,undefined);
  delete r.completedAt;delete r.signatures.driver;r.signatures.spotter.at='2026-07-01T19:00:00Z';put();res=await fetch(url+'/records/partial/pdf');assert.equal(res.status,410);
  r.signatures={};r.createdAt=now.toISOString();put();res=await fetch(url+'/records/partial/pdf');assert.equal(res.status,409);
  r.signatures={spotter:{name:'Spotter Test',at:now.toISOString(),strokes:[[[.1,.1],[.2,.2]]]}};
  const {buildHasPbbPdf,templateChecks}=load('hasPbbPdf');
  for(const type of ['arrival','departure']){
   const record={...r,type,pdfScope:'spotter',answers:{driver:{serviceable:true,d1:true},spotter:{cables:true,stand:true,stopped:true,chocks:true,path:true,'d-cables':true}},ready:{driver:true,spotter:true},movingAt:'now',dockedAt:'now'};
   const checks=templateChecks(record);assert.equal(checks[type==='arrival'?1:0],false);assert.equal(checks[type==='arrival'?4:5],true);
   const pdf=await buildHasPbbPdf(record);assert.ok(pdf.length>10000);
  }

 }finally{service.close();await new Promise(resolve=>server.close(resolve));db.close();}
});
