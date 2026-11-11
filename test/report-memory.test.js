import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import express from 'express';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url);
const {createReportTemplateCache,dataOnly}=require('../migration-runtime/has/server/reportTemplateCache');
const {template}=require('../migration-runtime/has/server/hasReports');
const {createHoursTemplate}=require('../migration-runtime/has/server/hasReportHours');
const scope={station:'LAX',account:'MU'};
const fixture=()=>{const workbook={largeBuffer:Buffer.alloc(1024)};workbook.self=workbook;return {kind:'da',cells:{C6:{value:'MU583',style:{bold:true}}},days:[{day:1,start:6,end:9}],workbook};};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('read cache shares concurrent loads, discards workbooks, and isolates every caller mutation',async t=>{
 let calls=0;const cache=createReportTemplateCache({load:async()=>{calls++;return fixture();}});t.after(()=>cache.close());
 const models=await Promise.all(Array.from({length:20},()=>cache.read('da','2026-11',scope)));
 assert.equal(calls,1);assert.equal(cache.stats().entries,1);assert.equal(cache.stats().pending,0);
 for(const model of models)assert.equal(Object.hasOwn(model,'workbook'),false);
 models[0].cells.C6.value='EDITED';models[0].cells.C6.style.bold=false;models[0].days[0].start=100;
 const next=await cache.read('da','2026-11',scope);assert.equal(next.cells.C6.value,'MU583');assert.equal(next.cells.C6.style.bold,true);assert.equal(next.days[0].start,6);assert.equal(models[1].cells.C6.value,'MU583');
});
test('templates are separated by workspace, month, inserted rows and template version',async t=>{
 let calls=0,version=1;const cache=createReportTemplateCache({load:async()=>{calls++;return fixture();},version:()=>version});t.after(()=>cache.close());
 await cache.read('da','2026-11',scope);await cache.read('da','2026-11',{...scope,account:'CI'});await cache.read('da','2026-12',scope);await cache.read('da','2026-11',scope,{1:1});version++;await cache.read('da','2026-11',scope);assert.equal(calls,5);
});
test('idle expiration, LRU count and serialized size limits evict retained models',async t=>{
 let now=0,calls=0;const cache=createReportTemplateCache({load:async()=>{calls++;return fixture();},now:()=>now,ttlMs:1000,maxEntries:2,maxSerializedBytes:2048});t.after(()=>cache.close());
 await cache.read('da','2026-01',scope);await cache.read('da','2026-02',scope);now=500;await cache.read('da','2026-01',scope);await cache.read('da','2026-03',scope);
 assert.equal(cache.stats().entries,2);await cache.read('da','2026-02',scope);assert.equal(calls,4);
 now=1600;cache.prune();assert.equal(cache.stats().entries,0);assert.equal(cache.stats().serializedBytes,0);
 const small=createReportTemplateCache({load:async()=>fixture(),maxSerializedBytes:1});t.after(()=>small.close());await small.read('da','2026-01',scope);assert.equal(small.stats().entries,0);
});
test('distinct Excel parses have bounded concurrency and a full pending queue rejects safely',async t=>{
 const releases=[];let running=0,peak=0;
 const cache=createReportTemplateCache({maxConcurrent:2,maxPending:3,load:async()=>{running++;peak=Math.max(peak,running);await new Promise(resolve=>releases.push(resolve));running--;return fixture();}});t.after(()=>cache.close());
 const tasks=[1,2,3].map(n=>cache.read('da','2026-0'+n,scope));await flush();assert.equal(releases.length,2);
 await assert.rejects(cache.read('da','2026-04',scope),e=>e.status===503);
 releases.shift()();await flush();assert.equal(releases.length,2);for(const release of releases)release();await Promise.all(tasks);assert.equal(peak,2);assert.equal(cache.stats().pending,0);
});
test('failed loads can be retried and shutdown rejects queued work without retaining models',async t=>{
 let calls=0;const cache=createReportTemplateCache({load:async()=>{if(++calls===1)throw Error('read failed');return fixture();}});t.after(()=>cache.close());
 await assert.rejects(cache.read('da','2026-11',scope),/read failed/);await cache.read('da','2026-11',scope);assert.equal(calls,2);
 cache.close();assert.equal(cache.stats().entries,0);await assert.rejects(cache.read('da','2026-11',scope),e=>e.status===503);
});
test('real DA/WWH read models retain all calculations, styles and inserted rows while dropping only workbooks',async t=>{
 const cache=createReportTemplateCache({load:template});t.after(()=>cache.close());
 for(const kind of ['da','wwh']){
  const extraRows=kind==='da'?{9:2}:{};
  const full=await template(kind,'2026-11',scope,extraRows),compact=await cache.read(kind,'2026-11',scope,extraRows);
  assert.equal(full.workbook.worksheets.length,13);assert.deepEqual(compact,dataOnly(full));
 }
});
test('WWH export keeps its selected workbook but reads prior months without keeping other workbooks',async()=>{
 const calls=[];
 const make=(month,workbook)=>({kind:'wwh',month,cells:{B5:{value:'1-7'},C5:{value:''},B6:{value:''},B7:{value:''},B8:{value:''},B9:{value:''},B10:{value:''},C6:{value:''},C7:{value:''},C8:{value:''},C9:{value:''},C10:{value:''}},...(workbook?{workbook:{marker:true}}:{})});
 const read=(scope,kind,month)=>({values:month==='2026-01'?{C5:8}:{}});
 const scoped=createHoursTemplate({template:async(k,m)=>{calls.push('full:'+m);return make(m,true);},historyTemplate:async(k,m)=>{calls.push('data:'+m);return make(m,false);},read,apply(model,values){for(const [a,v]of Object.entries(values))model.cells[a].value=v;}});
 const model=await scoped('wwh','2026-03',scope);assert.deepEqual(calls,['full:2026-03','data:2026-02','data:2026-01']);assert.equal(model.cells.C5.value,8);assert.deepEqual(model.workbook,{marker:true});
});
test('annual Excel export retains every month, saved values, print settings and hidden DA sources',async t=>{
 const {registerHasReports}=require('../migration-runtime/has/server/hasReports');
 const db=new Database(':memory:'),employee={id:'sup',name:'Supervisor',position:'Supervisor',...scope,reportAdmin:true};
 const app=express(),reports=registerHasReports(app,{employees:{db,get:()=>({accounts:[scope],employees:[employee]})},profiles:{linked:()=>employee},authenticate:async()=>({email:'lake@mu.com'}),reportDb:db});
 reports.financeSource.database();
 for(let m=1;m<=12;m++)for(const kind of ['da','wwh'])db.prepare('INSERT INTO has_reports VALUES(?,?,?,?)').run(JSON.stringify(['LAX','MU']),kind,'2026-'+String(m).padStart(2,'0'),JSON.stringify({revision:1,values:kind==='da'?{C6:'MU'+m,F6:'10:01',L6:1,K6:100+m}:{C5:20,F5:140+m},formats:{},extraRows:{}}));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 t.after(async()=>{reports.close();await new Promise(resolve=>server.close(resolve));db.close();});
 const Excel=require('exceljs');
 for(const kind of ['da','wwh']){
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/has-report-api/'+kind+'/2026-11/export');assert.equal(response.status,200);
  const book=new Excel.Workbook();await book.xlsx.load(Buffer.from(await response.arrayBuffer()));
  for(let m=1;m<=12;m++){
   const month='2026-'+String(m).padStart(2,'0'),original=await template(kind,month,scope),sheet=book.getWorksheet(original.sheetName);
   assert.ok(sheet);assert.equal(sheet.pageSetup.orientation,original.workbook.getWorksheet(original.sheetName).pageSetup.orientation);
   assert.equal(sheet.pageSetup.printArea,original.workbook.getWorksheet(original.sheetName).pageSetup.printArea);
   if(kind==='da'){assert.equal(sheet.getCell('C6').value,'MU'+m);assert.equal(sheet.getCell('F6').numFmt,'hh:mm');}
   else{assert.equal(sheet.getCell('F5').value,140+m);assert.equal(book.getWorksheet(m===11?'DA Source':'DA Source '+original.sheetName).state,'hidden');}
  }
 }
});
