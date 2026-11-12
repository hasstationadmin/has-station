import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
import fs from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const time=require('../migration-runtime/has/public/has-pbb-time');
const items=require('../migration-runtime/has/public/has-pbb-data');
const {templateChecks}=require('../migration-runtime/has/server/hasPbbPdf');
const {createFlightTimeWriter}=require('../migration-runtime/has/server/hasPbbReportTime');

test('time formatting accepts pasted digits and preserves leading zeros; invalid clock times fail',()=>{
 for(const [input,expected] of [['1','1'],['12','12'],['123','12:3'],['1230','12:30'],['0804','08:04'],['08:04','08:04']])assert.equal(time.format(input),expected);
 for(const input of ['00:00','23:59','08:04'])assert.equal(time.valid(input),true);
 for(const input of ['24:00','12:60','1230','8:04','','12:'])assert.equal(time.valid(input),false);
});
test('departure cable and final PDF marks require recorded confirmations',()=>{
 const r={type:'departure',account:'MU',answers:{driver:{},spotter:{}},ready:{driver:true,spotter:true},movingAt:'now',signatures:{driver:{}}};
 assert.equal(templateChecks(r)[5],false);assert.equal(templateChecks(r)[11],false);
 r.answers.spotter['d-cables']=true;assert.equal(templateChecks(r)[5],true);
 r.ready.spotter=false;assert.equal(templateChecks(r)[5],false);
 r.finalConfirmation={confirmed:true};assert.equal(templateChecks(r)[11],true);
 const q=items.find(q=>q.id==='d-cables');assert.equal(q.role,'spotter');assert.equal(q.type,'departure');assert.equal(q.photo,'has-cables-stowed-v1.webp');
});
test('departure spotter position PDF mark follows Ready to go and its withdrawal',()=>{
 const r={type:'departure',account:'MU',answers:{driver:{},spotter:{}},ready:{driver:false,spotter:null}};
 assert.equal(templateChecks(r)[7],false);
 r.ready.spotter=true;assert.equal(templateChecks(r)[7],true);
 r.ready.spotter=false;assert.equal(templateChecks(r)[7],false);
 delete r.ready.spotter;assert.equal(templateChecks(r)[7],false);
});
test('arrival equipment confirmation matches the full rollers statement and does not infer legacy answers',()=>{
 const r={type:'arrival',answers:{driver:{equipment:true},spotter:{}},ready:{}};
 assert.equal(templateChecks(r)[3],false);
 r.answers.driver['equipment-rollers']=true;assert.equal(templateChecks(r)[3],true);
 r.answers.driver['equipment-rollers']=false;assert.equal(templateChecks(r)[3],false);
 const q=items.find(q=>q.id==='equipment-rollers');assert.equal(q.role,'driver');assert.equal(q.type,'arrival');assert.equal(q.phase,'pre');assert.match(q.text,/bumpers, rollers, safety shoe/);assert.equal(q.photo,'has-equipment-yellow-bumper-v4-has-v1.webp');
});
test('EK-only area question belongs to Spotter on both operations and PDF requires its saved Yes',()=>{
 for(const type of ['arrival','departure']){
  const q=items.find(q=>q.id==='ek-clear-'+type);assert.equal(q.role,'spotter');assert.equal(q.phase,'pre');
  assert.equal(items.applies(q,{account:'EK'}),true);assert.equal(items.applies(q,{account:'MU'}),false);
  const r={type,account:'EK',answers:{driver:{},spotter:{}},ready:{}};const index=type==='arrival'?7:3;
  assert.equal(templateChecks(r)[index],false);r.answers.spotter[q.id]=true;assert.equal(templateChecks(r)[index],true);
  r.account='MU';assert.equal(templateChecks(r)[index],false);
 }
});
test('PDF expires at 90 days; pruning removes the blob and retains checklist and signatures',()=>{
 const {PDF_RETENTION_MS,pdfAvailable,pruneExpiredPdfs}=require('../migration-runtime/has/server/hasPbbRetention');
 const completedAt='2026-08-01T12:00:00Z',r={completedAt,signatures:{driver:{name:'Driver'}},answers:{spotter:{}}},expiry=Date.parse(completedAt)+PDF_RETENTION_MS;
 assert.equal(pdfAvailable(r,new Date(expiry-1)),true);assert.equal(pdfAvailable(r,new Date(expiry)),false);
 const db=new Database(':memory:');db.exec('CREATE TABLE has_pbb_records(id TEXT,data TEXT,pdf BLOB)');
 try{db.prepare('INSERT INTO has_pbb_records VALUES(?,?,?)').run('old',JSON.stringify(r),Buffer.from('pdf'));db.prepare('INSERT INTO has_pbb_records VALUES(?,?,?)').run('new',JSON.stringify({...r,completedAt:new Date(expiry).toISOString()}),Buffer.from('pdf'));
 assert.equal(pruneExpiredPdfs(db,new Date(expiry)),1);const old=db.prepare('SELECT * FROM has_pbb_records WHERE id=?').get('old');assert.equal(old.pdf,null);assert.equal(JSON.parse(old.data).signatures.driver.name,'Driver');assert.ok(db.prepare('SELECT pdf FROM has_pbb_records WHERE id=?').get('new').pdf);
 }finally{db.close();}
});
test('DA writer matches date, flight and account, retains unrelated edits and retries idempotently',async()=>{
 const db=new Database(':memory:');db.exec('CREATE TABLE has_reports(scope TEXT,kind TEXT,month TEXT,data TEXT,PRIMARY KEY(scope,kind,month))');
 const key=s=>JSON.stringify([s.station,s.account]),scope={station:'LAX',account:'MU'};
 const read=(s,k,m)=>JSON.parse(db.prepare('SELECT data FROM has_reports WHERE scope=? AND kind=? AND month=?').get(key(s),k,m)?.data||'{"revision":0,"values":{}}');
 const put=(s,data)=>db.prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(s),'da','2026-11',JSON.stringify(data));
 put(scope,{revision:2,layoutRevision:1,extraRows:{9:1},values:{C60:'MU583',C61:'MU586',J61:'Keep me'}});
 let published=0;const writer=createFlightTimeWriter({database:()=>db,read,key,template:async()=>({days:[{day:8,start:54,end:58},{day:9,start:59,end:64}],cells:{}}),live:{publish:()=>published++}});
 const r={id:'arrival',station:'LAX',account:'MU',date:'2026-11-09',flightNo:'MU583',type:'arrival',blockTime:'08:04',signatures:{driver:{name:'Driver',at:'now'}}};
 try{await writer(r);assert.equal(read(scope,'da','2026-11').values.F60,'08:04');await writer(r);assert.equal(read(scope,'da','2026-11').revision,3);
 await writer({...r,id:'departure',type:'departure',flightNo:'MU586',blockTime:'11:21'});const saved=read(scope,'da','2026-11');assert.equal(saved.values.H61,'11:21');assert.equal(saved.values.J61,'Keep me');assert.equal(saved.values.F60,'08:04');assert.equal(saved.layoutRevision,1);
 await assert.rejects(writer({...r,flightNo:'UNKNOWN'}),/No matching flight/);await assert.rejects(writer({...r,account:'NZ'}),/No matching flight/);
 await assert.rejects(writer({...r,id:'reset'},()=>false),/Checklist changed/);assert.equal(published,3);
 }finally{db.close();}
});
test('driver screen formats digits, gates the signature, and saves the departure final check',()=>{
 const source=fs.readFileSync('migration-runtime/has/public/has-pbb-client.js','utf8'),start=source.indexOf(' const driverTimes='),end=source.indexOf(' function driverMovementCard()',start);
 let nodes={},sent,rendered=0;const record={id:'r',type:'departure',flightNo:'MU586',date:'2026-11-09',gate:'131',bridge:'L1'};
 const ctx={record,role:'driver',context:{employee:{name:'Driver'}},esc:String,hasPbbTime:time,$:id=>nodes[id],render:()=>rendered++,strokes:[],busy:false,update:value=>sent=value};
 vm.runInNewContext(source.slice(source.indexOf(' const displayName='),source.indexOf(' const historyTime='))+';globalThis.displayName=displayName;',ctx);
 vm.createContext(ctx);vm.runInContext(source.slice(start,end)+';globalThis.ui={signature,drawSignature};',ctx);
 assert.match(ctx.ui.signature(),/Enter Push Back Time/);nodes={'has-time-form':{},'has-driver-time':{value:'1230',selectionStart:4,setSelectionRange(){}},'has-time-error':{hidden:true}};
 ctx.ui.drawSignature();nodes['has-driver-time'].oninput();assert.equal(nodes['has-driver-time'].value,'12:30');nodes['has-time-form'].onsubmit({preventDefault(){}});assert.equal(rendered,1);
 assert.match(ctx.ui.signature(),/Final departure confirmation/);nodes={'has-final-confirm':{checked:false},'confirm-departure-final':{disabled:true}};
 ctx.ui.drawSignature();assert.equal(nodes['confirm-departure-final'].disabled,true);nodes['confirm-departure-final'].onclick();assert.equal(rendered,1);nodes['has-final-confirm'].onchange({target:{checked:true}});assert.equal(nodes['confirm-departure-final'].disabled,false);nodes['confirm-departure-final'].onclick();assert.equal(rendered,2);
 assert.match(ctx.ui.signature(),/Driver signature/);nodes={sign:{},'clear-signature':{},'edit-driver-time':{},'has-signature':{getContext:()=>({clearRect(){}})}};ctx.ui.drawSignature();nodes.sign.onclick();assert.equal(sent.blockTime,'12:30');assert.equal(sent.finalConfirmed,true);
 record.id='optional';assert.match(ctx.ui.signature(),/Push Back Time \(Optional\)/);assert.doesNotMatch(ctx.ui.signature(),/" required aria-describedby/);
 nodes={'has-time-form':{},'has-driver-time':{value:''},'has-time-error':{hidden:true}};ctx.ui.drawSignature();nodes['has-time-form'].onsubmit({preventDefault(){}});assert.equal(rendered,3);assert.match(ctx.ui.signature(),/Final departure confirmation/);
 record.id='arrival-optional';record.type='arrival';assert.match(ctx.ui.signature(),/Block Time \(Optional\)/);assert.doesNotMatch(ctx.ui.signature(),/" required aria-describedby/);nodes={'has-time-form':{},'has-driver-time':{value:'',focus(){}},'has-time-error':{hidden:true}};ctx.ui.drawSignature();nodes['has-time-form'].onsubmit({preventDefault(){}});assert.equal(nodes['has-time-error'].hidden,true);assert.equal(rendered,4);assert.match(ctx.ui.signature(),/Driver signature/);
});
test('server allows omitted arrival and departure time without syncing DA and validates supplied times',async()=>{
 const db=new Database(':memory:'),now=new Date('2026-11-09T20:00:00Z');
 const driver={id:'driver',name:'Driver',station:'LAX',account:'MU',position:'Agent',pbbId:'TEST',pbbExpiry:'2027-01-01'},spotter={...driver,id:'spotter',name:'Spotter'};
 const app=express();app.use(express.json());const service=require('../migration-runtime/has/server/hasPbb').registerHasPbb(app,{store:{db,now:()=>now},employees:{get:()=>({accounts:[{station:'LAX',account:'MU'}],employees:[driver,spotter]})},profiles:{status(){},linked:u=>u.uid==='spotter'?spotter:driver},authenticate:async req=>({uid:req.headers['x-test-role']||'driver',email:'test@example.test'}),buildPdf:async()=>Buffer.from('test'),sendProblemEmail:async()=>{},syncFlightTime:async()=>({cell:'H61'})});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 const r={id:'r',station:'LAX',account:'MU',date:'2026-11-09',flightNo:'MU586',gate:'131',bridge:'L1',type:'departure',revision:1,createdAt:now.toISOString(),answers:{driver:{},spotter:{d6:true}},ready:{driver:true,spotter:false},owners:{},signatures:{},delivery:{status:'pending'},movingAt:'now',dockedAt:'now'};
 for(const q of items.filter(q=>q.type==='departure'&&q.role==='driver'))r.answers.driver[q.id]=true;
 const put=()=>db.prepare('INSERT OR REPLACE INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run(r.id,r.station,r.account,r.date,r.flightNo,r.bridge,JSON.stringify(r));put();
 const post=async(body,role='driver')=>{const res=await fetch('http://127.0.0.1:'+server.address().port+'/has-pbb-api/records/r',{method:'POST',headers:{'Content-Type':'application/json','x-test-role':role},body:JSON.stringify({revision:1,role,...body})});return {status:res.status,data:await res.json()};};
 const strokes=[[[.1,.1],[.2,.2]]];
 try{let res=await post({action:'sign',strokes},'spotter');assert.equal(res.status,400);assert.match(res.data.error,/Complete your checks/);
 res=await post({action:'sign',strokes,blockTime:'24:99',finalConfirmed:true});assert.equal(res.status,400);assert.match(res.data.error,/Push Back Time/);
 res=await post({action:'sign',strokes,blockTime:'12:30'});assert.equal(res.status,400);assert.match(res.data.error,/Confirm all required/);
 res=await post({action:'sign',strokes,blockTime:'12:30',finalConfirmed:true});assert.equal(res.status,200);assert.equal(res.data.blockTime,'12:30');assert.equal(res.data.finalConfirmation.confirmed,true);assert.equal(res.data.daTimeSync.status,'saved');
 put();res=await post({action:'sign',strokes,finalConfirmed:true});assert.equal(res.status,200);assert.equal(res.data.blockTime,'');assert.equal(res.data.daTimeSync,undefined);
 put();res=await post({action:'sign',strokes,blockTime:'',finalConfirmed:true});assert.equal(res.status,200);assert.equal(res.data.blockTime,'');assert.equal(res.data.daTimeSync,undefined);
 r.type='arrival';for(const q of items.filter(q=>q.type==='arrival'&&q.role==='driver'))r.answers.driver[q.id]=true;put();res=await post({action:'sign',strokes});assert.equal(res.status,200);assert.equal(res.data.blockTime,'');assert.equal(res.data.daTimeSync,undefined);
 put();res=await post({action:'sign',strokes,blockTime:'27:30'});assert.equal(res.status,400);assert.match(res.data.error,/Block Time/);r.type='departure';
 r.completedAt='2026-01-01T00:00:00Z';put();db.prepare('UPDATE has_pbb_records SET pdf=? WHERE id=?').run(Buffer.from('expired'),'r');
 const expired=await fetch('http://127.0.0.1:'+server.address().port+'/has-pbb-api/records/r/pdf');assert.equal(expired.status,410);assert.match((await expired.json()).error,/90 days/);
 db.prepare('UPDATE has_pbb_records SET pdf=NULL WHERE id=?').run('r');await service.deliver('r');assert.equal(db.prepare('SELECT pdf FROM has_pbb_records WHERE id=?').get('r').pdf,null);
 }finally{service.close();await new Promise(resolve=>server.close(resolve));db.close();}
});
