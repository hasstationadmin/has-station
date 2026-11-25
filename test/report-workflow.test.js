import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import express from 'express';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url);
const {assess}=require('../migration-runtime/has/public/has-da-guide');
const {createPdfTimeReader}=require('../migration-runtime/has/server/hasPbbReportTime');
const {period,message,createSender,createMailer}=require('../migration-runtime/has/server/hasWheelchairMail');
const model=values=>({kind:'da',days:[{day:9,start:6,end:9}],cells:Object.fromEntries(Object.entries(values).map(([a,value])=>[a,{value}]))});
test('DA arrival requires ATA and aircraft without per-row flight count checks; unused rows are ignored',()=>{
 let m=model({C6:'MU583',E6:'10:05'});assert.deepEqual(assess(m).rows[0].missing.map(c=>c.address),['F6','D6']);
 Object.assign(m.cells,{F6:{value:0},L6:{value:1},D6:{value:'777-300'}});assert.equal(assess(m).complete,1);assert.equal(assess(m).rows.length,1);delete m.cells.L6;assert.equal(assess(m).complete,1);
});
test('DA departure requires ATD, Airborne and PAX; delayed departure requires reason',()=>{
 const m=model({C6:'MU586',G6:'11:30',D6:'777',L6:1});assert.deepEqual(assess(m).rows[0].missing.map(c=>c.address),['H6','I6','K6']);
 Object.assign(m.cells,{H6:{value:'11:31'},I6:{value:'11:45'},K6:{value:0}});assert.deepEqual(assess(m).rows[0].missing.map(c=>c.address),['J6']);m.cells.J6={value:'93 / Late arrival'};assert.equal(assess(m).complete,1);
 m.cells.H6.value='11:29';delete m.cells.J6;assert.equal(assess(m).complete,1);
 m.cells.G6.value='23:55';m.cells.H6.value='00:10';assert.equal(assess(m).incomplete,1);
 m.cells.J6={value:'Delay'};m.cells.K6.value='';assert.equal(assess(m).incomplete,1);
});
test('PDF fallback uses scoped matching DA row, handles Excel times and overrides incorrect supplied times',async()=>{
 const saved={updatedAt:'now',revision:2,extraRows:{9:1},values:{C8:'MU583',F8:0,G8:'12:00',H8:'12:30'}};let scope;
 const reader=createPdfTimeReader({read:(s,k,m)=>{scope=[s,k,m];return saved;},template:async()=>({days:[{day:9,start:6,end:9}],cells:{}})});
 const record={station:'LAX',account:'MU',date:'2026-11-09',flightNo:'MU583',type:'arrival',blockTime:''};
 assert.equal((await reader(record)).time,'00:00');assert.deepEqual(scope,[{station:'LAX',account:'MU'},'da','2026-11']);
 assert.equal((await reader({...record,type:'departure'})).time,'12:30');assert.equal((await reader({...record,blockTime:'08:00'})).time,'00:00');
 assert.equal(await reader({...record,flightNo:'MU999'}),null);saved.values.C9='MU583';assert.equal(await reader(record),null);delete saved.values.C9;saved.values.F8='25:00';assert.equal(await reader(record),null);assert.equal(await reader({...record,blockTime:'08:00'}),null);
});
test('wheelchair periods use Los Angeles 09:00 on 1st and 16th',()=>{
 assert.equal(period(new Date('2026-11-16T16:59:00Z')).key,'2026-10:16');assert.equal(period(new Date('2026-11-16T17:00:00Z')).key,'2026-11:1');
 assert.equal(period(new Date('2026-12-01T17:00:00Z')).key,'2026-11:16');assert.equal(period(new Date('2027-01-01T17:00:00Z')).key,'2026-12:16');
});
test('wheelchair MIME uses authorized sender and proper line breaks; duplicate reconciles',async()=>{
 let raw,sends=0;const gmail={users:{messages:{list:async()=>({data:{messages:[]}}),send:async request=>{sends++;raw=Buffer.from(request.requestBody.raw,'base64url').toString();return {data:{id:'sent'}};}}}};
 const send=createSender(async()=>({gmail,userId:'me',sender:'hasstationadmin@gmail.com'}));const msg=message(period(new Date('2026-11-16T18:00:00Z')),{arrival:1,departure:2,total:3});
 await send(msg,'2026-11:1');assert.match(raw,/From:.*hasstationadmin@gmail.com/);assert.ok(raw.includes('\r\nTo:'));assert.ok(msg.text.includes('\n\n'));assert.equal(sends,1);
 gmail.users.messages.list=async()=>({data:{messages:[{id:'existing'}]}});gmail.users.messages.get=async()=>({data:{payload:{headers:[{name:'Subject',value:msg.subject},{name:'To',value:msg.to},{name:'Cc',value:msg.cc}]}}});assert.equal(await send(msg,'2026-11:1'),'existing');assert.equal(sends,1);
});
test('mailer only sends entered half-month counts once on deadline',async()=>{
 const db=new Database(':memory:');let sent=0;const mail=createMailer({database:()=>db,read:()=>({updatedAt:'now',values:{O6:1,P6:2}}),template:async()=>({days:[{day:1,start:6,end:6}]}),sendEmail:async()=>{sent++;return 'id';},now:()=>new Date('2026-11-16T18:00:00Z')});
 try{await mail.tick();await mail.tick();assert.equal(sent,1);assert.equal(db.prepare('SELECT state FROM has_wheelchair_mail').get().state,'sent');}finally{mail.close();db.close();}
});
test('PDF backfill is persisted and downloads never read DA or change signed answers',async()=>{
 const db=new Database(':memory:'),now=new Date('2026-11-10T20:00:00Z'),employee={id:'driver',name:'Driver',station:'LAX',account:'MU',position:'Agent'};
 const app=express();app.use(express.json());let fallback={time:'08:04',source:'DA',field:'ATA',cell:'F6'},built=0,reads=0,pdfRecord;
 const service=require('../migration-runtime/has/server/hasPbb').registerHasPbb(app,{store:{db,now:()=>now},employees:{get:()=>({accounts:[employee],employees:[employee]})},profiles:{status(){},linked:()=>employee},authenticate:async()=>({uid:'driver',email:'test@example.test'}),resolvePdfTime:async r=>{reads++;return fallback;},buildPdf:async r=>{built++;pdfRecord=r;return Buffer.from(r.blockTime||'blank');},sendProblemEmail:async()=>{}});
 const record={id:'r',station:'LAX',account:'MU',date:'2026-11-10',flightNo:'MU583',gate:'131',bridge:'L1',type:'arrival',revision:1,completedAt:now.toISOString(),createdAt:now.toISOString(),blockTime:'09:00',signatures:{driver:{name:'Driver'},spotter:{name:'Spotter'}},delivery:{status:'ready'},discordDelivery:{status:'sent'}};
 db.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data,pdf) VALUES(?,?,?,?,?,?,?,?)').run('r','LAX','MU',record.date,'MU583','L1',JSON.stringify(record),Buffer.from('old-blank'));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});const url='http://127.0.0.1:'+server.address().port+'/has-pbb-api/records/r/pdf';
 try{const batch=await service.backfillPdfTimes();assert.equal(batch.updated,1);assert.equal(reads,1);let res=await fetch(url);assert.equal(res.status,200);assert.equal(await res.text(),'08:04');assert.equal(pdfRecord.pdfDaTime.field,'ATA');assert.equal(service.get('r').blockTime,'09:00');assert.equal(service.get('r').discordDelivery.status,'sent');await fetch(url);assert.equal(built,1);assert.equal(reads,1);
 fallback={...fallback,time:'08:05'};res=await fetch(url);assert.equal(await res.text(),'08:04');assert.equal(reads,1);
 await service.backfillPdfTimes({station:'LAX',account:'MU'},'2026-11');res=await fetch(url);assert.equal(await res.text(),'08:05');assert.equal(built,2);assert.equal(reads,2);assert.equal(service.get('r').blockTime,'09:00');await service.backfillPdfTimes({station:'LAX',account:'MU'},'2026-11');assert.equal(built,2);fallback=null;await service.backfillPdfTimes({station:'LAX',account:'MU'},'2026-11');res=await fetch(url);assert.equal(await res.text(),'09:00');assert.equal(service.get('r').blockTime,'09:00');
 }finally{service.close();await new Promise(resolve=>server.close(resolve));db.close();}
});
