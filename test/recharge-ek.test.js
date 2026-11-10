import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import express from 'express';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url),ek=require('../migration-runtime/has/server/hasRechargeEk'),recharge=require('../migration-runtime/has/server/hasRecharge'),Excel=require('exceljs');
const scope={station:'LAX',account:'EK'},categories=['ST','T5','DT','TRAIN'];
test('EK validates all six roles, retains 24 hour cells, and other accounts keep three roles',()=>{
 const entry={day:9,lines:ek.roles.map((role,i)=>({row:23+i,name:role,role,category:categories[i%4],hours:1.25})),formats:{Z23:{bold:true},Y23:{align:'right'}}};
 const saved=recharge.validate(entry,'2026-11',[],scope);assert.equal(saved.lines.length,6);assert.equal(saved.formats.Z23.bold,true);
 assert.throws(()=>recharge.validate(entry,'2026-11',[],{station:'LAX',account:'MU'}),/role, category/);
 assert.equal(recharge.totals([saved],scope)[9].length,24);
});
test('legacy EK entries and formatting migrate by role without losing hours',()=>{
 const saved=ek.normalize({revision:2,entries:[{day:9,lines:[{role:'Agent',category:'ST',hours:2},{role:'Duty Manager',category:'DT',hours:3}],formats:{B23:{bold:true},N23:{italic:true},K23:{color:'#123456'}}}],roleLabels:['Agent','Supervisor','Duty Manager']});
 assert.deepEqual(saved.roleLabels,ek.roles);assert.deepEqual(saved.entries[0].lines.map(l=>l.role),['CSA','Manager']);assert.equal(saved.entries[0].formats.V23.bold,true);assert.equal(saved.entries[0].formats.Z23.italic,true);assert.equal(saved.entries[0].formats.C23.color,'#123456');assert.deepEqual(ek.normalize(saved),saved);
 const totals=ek.totals(saved.entries)[9];assert.equal(totals[20],2);assert.equal(totals[2],3);
});
test('EK workbook follows the six named CSV groups, exports the monthly summary and daily pages and totals every category',async()=>{
 const entries=[{day:9,lines:ek.roles.flatMap((role,g)=>categories.map((category,c)=>({row:23+g,name:role,role,category,hours:g+c+1}))),rows:[],fields:{},reason:'Test charge'},{day:9,lines:[{row:23,name:'Extra',role:'CSA',category:'ST',hours:2}],fields:{}}];
 const book=await recharge.workbook('2026-11',scope,entries),summary=book.worksheets[0];
 assert.equal(summary.getCell('B4').value,'EMIRATES - LAX');assert.equal(summary.getCell('B8').value,'MANAGER');assert.equal(summary.getCell('V8').value,'LOUNGE');assert.equal(summary.getCell('AF8').value,'CSA');assert.equal(summary.getColumn('AA').hidden,true);assert.equal(summary.getCell('AA10').value,null);assert.equal(summary.pageSetup.printArea,'A1:AJ47');
 assert.deepEqual(book.worksheets.map(sheet=>sheet.name),['Summary',...Array.from({length:30},(_,i)=>String(i+1)),'9-2']);
 assert.equal(book.getWorksheet('9').pageSetup.printArea,'A1:AI60');
 assert.equal(book.getWorksheet('9').getCell('H4').value.toISOString(),'2026-11-09T00:00:00.000Z');
 assert.equal(book.getWorksheet('9').getCell('AA23').value,6);
 assert.equal(book.getWorksheet('9-2').getCell('AA18').value,2);
 assert.equal(summary.getCell('AF18').formula,"SUM('9'!AA55,'9-2'!AA55)");
 for(let g=0;g<6;g++)for(let c=0;c<4;c++)assert.equal(summary.getCell(18,[2,7,12,17,22,32][g]+c).result,g+c+1+(g===5&&c===0?2:0));
 assert.equal(summary.getCell('AF42').result,8);assert.equal(summary.getCell('AI42').result,9);
 const bytes=await require('../migration-runtime/has/server/hasReportLayout').exportWorkbook(book,'Summary'),roundtrip=new Excel.Workbook();await roundtrip.xlsx.load(bytes);
 for(const sheet of roundtrip.worksheets)sheet.eachRow(row=>row.eachCell(cell=>{assert.ok(!JSON.stringify(cell.value).includes('#REF!'));}));
 const ordinary=await recharge.workbook('2026-11',{station:'LAX',account:'MU'},[]);assert.equal(ordinary.worksheets[0].getCell('C10').value,'Agent');assert.equal(ordinary.worksheets[0].pageSetup.printArea,'A1:N45');
});
test('EK daily screen provides all 24 hours per row and preserves typed remarks and totals',()=>{
 const {document,window}=parseHTML('<html><body></body></html>');let dirty=0;
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/has-recharge-details.js','utf8'),{window,document});
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/has-recharge-ek.js','utf8'),{window,document,structuredClone,CustomEvent:window.CustomEvent});
 const result=window.hasRechargeEk.grid({state:{scope,month:'2026-11',roleLabels:ek.roles},entry:{day:9,lines:[{row:23,name:'CSA',role:'CSA',category:'ST',hours:4,reason:'Reason'}],fields:{}},editable:true,roles:ek.roles,cats:categories,onDirty:()=>dirty++,isBusy:()=>false});
 assert.equal(result.inputs.V23.value,'4');assert.equal(result.inputs.Z23.value,'Reason');assert.equal(result.table.querySelector('[data-form-cell="V60"]').textContent,'4.00');assert.equal(Object.keys(result.inputs).filter(a=>/^[B-Y]23$/.test(a)).length,24);
 result.inputs.V23.value='5';result.inputs.V23.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(result.table.querySelector('[data-form-cell="V60"]').textContent,'5.00');assert.equal(dirty,1);
});
test('EK summary screen shows six role groups with 24 category columns and no removed error group',async()=>{
 const {document,window}=parseHTML('<html><body><div id="report-editor"></div><div id="report-instructions"></div><div id="report-export"></div><div id="report-status"></div></body></html>');
 window.hasReportRequest=async()=>({month:'2026-11',scope,roles:ek.roles,roleLabels:ek.roles,entries:[],totals:{},revision:0,summaryFormats:{}});window.hasReportGrid={attach:()=>({destroy(){}})};window.hasReportAlignment={paint(){}};
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/has-recharge.js','utf8'),{window,document,structuredClone});
 await window.hasRecharge.open('2026-11');const table=document.querySelector('.recharge-summary');assert.ok(table);assert.equal(table.querySelectorAll('thead input').length,6);assert.equal(table.querySelectorAll('thead tr')[1].children.length,24);assert.equal(table.querySelector('tbody tr').children.length,25);assert.ok(!table.textContent.includes('#REF!'));
});
test('EK API exposes six roles and saves all six role categories with a revision check',async()=>{
 const db=new Database(':memory:');db.exec('CREATE TABLE has_reports(scope TEXT,kind TEXT,month TEXT,data TEXT,PRIMARY KEY(scope,kind,month))');
 const key=s=>JSON.stringify([s.station,s.account]),read=(s,k,m)=>JSON.parse(db.prepare('SELECT data FROM has_reports WHERE scope=? AND kind=? AND month=?').get(key(s),k,m)?.data||'{"revision":0,"values":{}}');
 const app=express();app.use(express.json());recharge.register(app,{context:()=>({scope,employee:{name:'Test',reportAdmin:true}}),database:()=>db,read,key,handler:fn=>async(req,res)=>{try{await fn(req,res);}catch(e){res.status(e.status||400).json({error:e.message});}},template:async()=>({cells:{B5:{value:'1-30'}}}),live:{publish(){}}});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));}),url='http://127.0.0.1:'+server.address().port+'/has-report-api/rechargeable/2026-11';
 try{let response=await fetch(url),data=await response.json();assert.deepEqual(data.roles,ek.roles);assert.equal(data.roleLabels.length,6);
 response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:0,entry:{day:9,lines:ek.roles.map((role,i)=>({row:23+i,name:role,role,category:'ST',hours:1}))}})});assert.equal(response.status,200);data=await response.json();assert.equal(data.entries[0].lines.length,6);assert.equal(data.ekFormatVersion,1);
 response=await fetch(url);data=await response.json();assert.equal(data.totals[9].length,24);assert.equal(data.totals[9].reduce((a,b)=>a+b,0),6);
 response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:0,roleLabels:ek.roles})});assert.equal(response.status,409);
 }finally{await new Promise(resolve=>server.close(resolve));db.close();}
});
