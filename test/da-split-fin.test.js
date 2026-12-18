import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url);
const delayCodes=require('../migration-runtime/has/public/has-delay-codes');
const {parseEmail,parseDelay}=require('../migration-runtime/has/server/hasMuEmail');
const split=require('../migration-runtime/has/server/hasDaSplit');
const {createConfigFlightSync}=require('../migration-runtime/has/server/hasReportFlightConfig');
const {template}=require('../migration-runtime/has/server/hasReports');
const {summarize}=require('../migration-runtime/has/server/finOverview');
const {setInput}=require('../migration-runtime/has/public/has-report-math');

test('HAS delay codes are 11-19 and 31, numeric, alpha and sub-codes',()=>{
 for(const code of ['11','15','19','31','31A','PD','GD'])assert.equal(delayCodes.isHas(code),true,code);
 for(const code of ['10','20','32','93','81','GL'])assert.equal(delayCodes.isHas(code),false,code);
 assert.deepEqual(delayCodes.codesInText('DELAY 15 ON 11 LATE PAX, 20 MINS ON 93'),['11','93']);
 assert.equal(delayCodes.hasDelayIn('0:25 / 31 / loadsheet late'),true);
 assert.equal(delayCodes.hasDelayIn('DELAY 25 MINS ATC 81'),false);
 assert.equal(delayCodes.hasDelayIn('15 MINS'),false);
});

test('MVT delay lines: spaces, multiple codes, sub-codes, alpha codes and missing time',()=>{
 assert.equal(parseDelay('MVT\nDL 11/31/0010/0005\nSI 31: LOADSHEET'),'DELAY 10 ON 11, 05 MINS ON 31 LOADSHEET');
 assert.equal(parseDelay('MVT\nDLPD/0012'),'DELAY 12 ON 11');
 assert.equal(parseDelay('MVT\nDL31A/0020'),'DELAY 20 ON 31A');
 assert.equal(parseDelay('MVT\nDL93'),'DELAY ON 93');
 const received=Date.parse('2026-12-10T20:00:00Z');
 const body='MVT\nMU586/10.B2002.LAX\nAD1505/1515 EA0300 PVG\nDL11/0015\nPX250';
 const [record]=parseEmail('MVT MU586/10DEC',body,received);
 assert.equal(record.hasDelay,true);assert.match(record.fields.J,/ON 11/);
 assert.equal(parseEmail('MVT MU586/10DEC',body.replace('DL11','DL81'),received)[0].hasDelay,false);
});

const scope={station:'LAX',account:'LHG'};
function fixture(){
 const db=new Database(':memory:');
 db.exec('CREATE TABLE has_reports(scope TEXT,kind TEXT,month TEXT,data TEXT,PRIMARY KEY(scope,kind,month));CREATE TABLE has_pbb_schedule(singleton INTEGER,data TEXT);CREATE TABLE has_pbb_records(station TEXT,account TEXT,date TEXT,data TEXT)');
 const pairs=[{...scope,inbound:{flightNo:'LH452',days:[1,2,3,4,5,6,7]},outbound:{flightNo:'LH453',days:[1,2,3,4,5,6,7]}},{...scope,inbound:{flightNo:'LX40',days:[1,2,3,4,5,6,7]},outbound:{flightNo:'LX41',days:[1,2,3,4,5,6,7]}}];
 db.prepare('INSERT INTO has_pbb_schedule VALUES(1,?)').run(JSON.stringify({pairs}));
 const key=split.storageKey,read=(s,k,m)=>JSON.parse(db.prepare('SELECT data FROM has_reports WHERE scope=? AND kind=? AND month=?').get(key(s),k,m)?.data||'{"revision":0,"values":{}}');
 const options={pbbDatabase:db,database:()=>db,read,key,template,live:{publish(){}}};
 return {db,read,key,options,sync:createConfigFlightSync(options),migrate:split.createSplitMigration(options)};
}
test('LHG DA splits into LH (original key) and LX reports',async()=>{
 assert.deepEqual(split.parts(scope),['LH','LX']);
 assert.equal(split.storageKey(split.scopeFor(scope,'LH')),JSON.stringify(['LAX','LHG']));
 assert.equal(split.storageKey(split.scopeFor(scope,'LX')),JSON.stringify(['LAX','LHG','LX']));
 assert.equal(split.scopeForFlight(scope,'LX 41').part,'LX');assert.equal(split.scopeForFlight(scope,'LH453').part,'LH');
 assert.equal(split.storageKey({station:'LAX',account:'MU'}),JSON.stringify(['LAX','MU']));
 const f=fixture();
 // Combined DA written before the split.
 await f.sync({...scope},'2026-12');
 const combined=f.read(scope,'da','2026-12');assert.equal(combined.values.C6,'LH452');assert.equal(combined.values.C8,'LX40');
 combined.values.J9='DELAY 20 ON 31';f.db.prepare('UPDATE has_reports SET data=?').run(JSON.stringify(combined));
 assert.equal(await f.migrate(scope,'2026-12'),true);
 const lh=f.read(split.scopeFor(scope,'LH'),'da','2026-12'),lx=f.read(split.scopeFor(scope,'LX'),'da','2026-12');
 assert.equal(lh.values.C6,'LH452');assert.equal(lh.values.C8,undefined);assert.equal(lh.splitParts,true);
 assert.equal(lx.values.C8,'LX40');assert.equal(lx.values.J9,'DELAY 20 ON 31');assert.equal(lx.values.C6,undefined);
 assert.equal(await f.migrate(scope,'2026-12'),false);
 // Config sync per part only adds that airline's flights.
 for(const part of split.allScopes(scope))await f.sync(part,'2026-12');
 const after=f.read(split.scopeFor(scope,'LH'),'da','2026-12'),cs=Object.entries(after.values).filter(([a])=>/^C\d+$/.test(a)).map(([,v])=>v);
 assert.ok(cs.every(v=>v.startsWith('LH')));
 const lxAfter=f.read(split.scopeFor(scope,'LX'),'da','2026-12');assert.ok(Object.entries(lxAfter.values).filter(([a])=>/^C\d+$/.test(a)).every(([,v])=>v.startsWith('LX')));
});

test('FIN summary: completion up to today and HAS delay per day',async()=>{
 const f=fixture();const lx=split.scopeFor(scope,'LX');
 await f.sync(lx,'2026-12');const saved=f.read(lx,'da','2026-12');
 const model=await template('da','2026-12',lx,saved.extraRows);
 for(const [a,v] of Object.entries({...saved.values,E6:'16:30',F6:'16:40',G7:'19:30',H7:'19:45',I7:'20:00',K7:'210',J7:'DELAY 15 ON 11 LATE PAX',D6:'B777',D7:'B777'}))setInput(model.cells[a],v);
 const summary=summarize(model,'2026-12','2026-12-02');
 assert.equal(summary.days.length,2);
 assert.equal(summary.days[0].complete,2);assert.equal(summary.days[0].hasDelays,1);assert.equal(summary.days[0].hasDelayFlights[0].flight,'LX41');
 assert.equal(summary.rows,4);assert.equal(summary.complete,2);assert.equal(summary.completion,50);assert.equal(summary.hasDelays,1);
 const {totals}=require('../migration-runtime/has/server/finOverview').table(model);assert.ok(totals&&totals.flights!==''&&totals.otp!=='');
});

test('MVT import marks HAS Delay (M) with one per delayed flight in the day',async()=>{
 const {createImporter}=require('../migration-runtime/has/server/hasMuEmail');
 const db=new Database(':memory:');
 db.exec('CREATE TABLE has_reports(scope TEXT,kind TEXT,month TEXT,data TEXT,PRIMARY KEY(scope,kind,month));CREATE TABLE has_mu_email_events(id TEXT PRIMARY KEY);CREATE TABLE has_mu_email_sources(id TEXT PRIMARY KEY,received INTEGER,message TEXT,kind TEXT,value TEXT)');
 const key=split.storageKey,read=(s,k,m)=>JSON.parse(db.prepare('SELECT data FROM has_reports WHERE scope=? AND kind=? AND month=?').get(key(s),k,m)?.data||'{"revision":0,"values":{}}');
 const importer=createImporter({database:()=>db,read,key,template,live:{publish(){}},getClient:()=>{throw Error('no gmail');}});
 const received=Date.parse('2026-12-10T23:00:00Z');
 const mail=(flight,dl)=>parseEmail('MVT '+flight+'/10DEC','MVT\n'+flight+'/10.B2002.LAX\nAD1505/1515 EA0300 PVG\n'+dl+'\nPX250',received)[0];
 await importer.apply(mail('MU586','DL11/0015'),'m1',received);
 await importer.apply(mail('MU588','DL31/0020'),'m2',received+1);
 await importer.apply(mail('MU578','DL81/0020'),'m3',received+2);
 const saved=read({station:'LAX',account:'MU'},'da','2026-12'),model=await template('da','2026-12',{station:'LAX',account:'MU'});
 const day=model.days.find(d=>d.day===10);
 assert.equal(saved.values['M'+day.start],2);
});

test('FIN download returns the DA Excel of the chosen report, owner only',async t=>{
 const express=require('express'),Excel=require('exceljs');
 const {registerHasReports}=require('../migration-runtime/has/server/hasReports');
 const mu={station:'LAX',account:'MU'},db=new Database(':memory:'),employee={id:'sup',name:'Supervisor',position:'Supervisor',...mu,reportAdmin:true};
 let email='lake@mu.com';
 const app=express(),reports=registerHasReports(app,{employees:{db,get:()=>({accounts:[mu,scope],employees:[employee]})},profiles:{linked:()=>employee},authenticate:async()=>({email}),reportDb:db});
 reports.financeSource.database();
 db.prepare('INSERT INTO has_reports VALUES(?,?,?,?)').run(JSON.stringify(['LAX','LHG','LX']),'da','2026-12',JSON.stringify({revision:1,values:{C6:'LX40',F6:'16:40'},formats:{},extraRows:{}}));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 t.after(async()=>{reports.close();await new Promise(resolve=>server.close(resolve));db.close();});
 const url='http://127.0.0.1:'+server.address().port+'/has-report-api/fin-export/2026-12?station=LAX&account=LHG&part=LX';
 const response=await fetch(url);assert.equal(response.status,200);assert.match(response.headers.get('content-disposition'),/_LX\.xlsx/);
 const book=new Excel.Workbook();await book.xlsx.load(Buffer.from(await response.arrayBuffer()));
 assert.equal(book.getWorksheet((await template('da','2026-12',scope)).sheetName).getCell('C6').value,'LX40');
 email='someone@example.com';assert.equal((await fetch(url)).status,403);
});

test('MVT for any airline goes to the Flight Config account of its flight (LH → LHG · LH, LX → LHG · LX)',async()=>{
 const {createImporter}=require('../migration-runtime/has/server/hasMuEmail');
 const f=fixture(),pairs=JSON.parse(f.db.prepare('SELECT data FROM has_pbb_schedule').get().data).pairs;
 f.db.exec('CREATE TABLE has_mu_email_events(id TEXT PRIMARY KEY);CREATE TABLE has_mu_email_sources(id TEXT PRIMARY KEY,received INTEGER,message TEXT,kind TEXT,value TEXT)');
 const importer=createImporter({database:()=>f.db,read:f.read,key:f.key,template,live:{publish(){}},schedule:()=>pairs,getClient:()=>{throw Error('no gmail');}});
 const received=Date.parse('2026-12-10T23:00:00Z');
 const [lh]=parseEmail('MVT LH453/10DEC','MVT\nLH0453/10.DAIMA.LAX\nAD2205/2220 EA0900 FRA\nDL12/0010\nPX402',received);
 assert.equal(lh.station,'LAX');assert.equal(lh.notes.registration,'DAIMA');
 const scope=await importer.apply(lh,'x1',received);assert.deepEqual(scope,{station:'LAX',account:'LHG',part:'LH'});
 const [lx]=parseEmail('MVT LX41/10DEC','MVT\nLX41/10.HBJHA.LAX\nAD2205/2215\nPX250',received);
 assert.equal((await importer.apply(lx,'x2',received)).part,'LX');
 const model=await template('da','2026-12',scope),day=model.days.find(d=>d.day===10),lhSaved=f.read(scope,'da','2026-12');
 const row=[...Array(day.end-day.start+1)].map((_,i)=>day.start+i).find(r=>lhSaved.values['C'+r]==='LH0453');
 assert.ok(row);assert.equal(lhSaved.values['K'+row],402);assert.equal(lhSaved.values['M'+day.start],1);
 const [other]=parseEmail('MVT AA12/10DEC','MVT\nAA12/10.N123AA.LAX\nAD2205/2215',received);
 await assert.rejects(importer.apply(other,'x3',received),/No Flight Config account/);
});

test('FIN: a flight with neither STA nor STD is not complete; OTP without flights shows a dash',async()=>{
 const fin=require('../migration-runtime/has/server/finOverview'),{template}=require('../migration-runtime/has/server/hasReports'),{setInput}=require('../migration-runtime/has/public/has-report-math');
 const model=await template('da','2026-12',{station:'LAX',account:'BF'});setInput(model.cells.C11,'BF730');setInput(model.cells.D11,'A350-900');
 const summary=fin.summarize(model,'2026-12','2026-12-17');assert.equal(summary.rows,1);assert.equal(summary.complete,0);
 assert.equal(fin.table(model).totals.otp,'—');
});

test('imported MVT emails get the STATION/MVT/ACCOUNT Gmail label of their Flight Config account',async()=>{
 const {createImporter}=require('../migration-runtime/has/server/hasMuEmail');
 const f=fixture(),pairs=JSON.parse(f.db.prepare('SELECT data FROM has_pbb_schedule').get().data).pairs,received=Date.parse('2026-12-10T23:00:00Z');
 const created=[],modified=[],logs=[];let denied=false;
 const message={id:'m1',internalDate:String(received),labelIds:['INBOX'],payload:{mimeType:'text/plain',headers:[{name:'Subject',value:'MVT LX41/10DEC'}],body:{data:Buffer.from('MVT\nLX41/10.HBJHA.LAX\nAD2205/2215\nPX250').toString('base64url')}}};
 const gmail={users:{getProfile:async()=>({data:{emailAddress:'box@example.test'}}),messages:{list:async()=>({data:{messages:[{id:'m1'}]}}),get:async()=>({data:message}),modify:async req=>{if(denied)throw Object.assign(Error('Insufficient Permission'),{code:403});modified.push(req);return {data:{}};}},labels:{list:async()=>({data:{labels:[{id:'L1',name:'LAX/MVT/MU'}]}}),create:async req=>{created.push(req.requestBody.name);return {data:{id:'L2'}};}}}};
 const importer=createImporter({database:()=>f.db,read:f.read,key:f.key,template,live:{publish(){}},schedule:()=>pairs,getClient:async()=>({gmail,userId:'me'}),mailbox:'box@example.test',now:()=>received+3600000,log:m=>logs.push(m)});
 await importer.tick();
 assert.deepEqual(created,['LAX/MVT/LHG']);assert.deepEqual(modified.map(r=>[r.id,r.requestBody.addLabelIds,r.requestBody.removeLabelIds]),[['m1',['L2'],['INBOX']]]);
 assert.equal(f.read({station:'LAX',account:'LHG',part:'LX'},'da','2026-12').revision>0,true);
 // Without the Gmail permission the import still works and labelling pauses with one log line.
 f.db.exec('DELETE FROM has_mu_email_seen2');denied=true;message.labelIds=[];await importer.tick();
 assert.equal(logs.filter(l=>/MVT labels/.test(l)).length,1);
});

test('MVT import does not rest by default (keeps labelling all day)',()=>{
 const {createImporter}=require('../migration-runtime/has/server/hasMuEmail');
 assert.equal(createImporter({database:()=>null,read:()=>({}),key:()=>'',template:async()=>null,live:{publish(){}}}).resting(),false);
});
