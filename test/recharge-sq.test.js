import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import express from 'express';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url);
const sq=require('../migration-runtime/has/server/hasRechargeSq');
const recharge=require('../migration-runtime/has/server/hasRecharge');
const Excel=require('exceljs'),Zip=require('jszip');
const scope={station:'LAX',account:'SQ'};
const fields=[9,10,12,13].flatMap(row=>['B','F','I','M','P','S'].map(col=>col+row)).concat(['A17','A18','A19']);
const entry={day:9,flight:'SQ35',reason:'Fixture charge',fields:{M9:'SQ37',P9:'15:20'},lines:sq.roles.map((role,index)=>({row:23+index,name:role,role,category:'ST',hours:index+1}))};

test('LAX/SQ supports CLC and preserves legacy hours and formatting by role',()=>{
 assert.equal(recharge.validate(entry,'2026-11',[],scope).lines.length,4);
 assert.throws(()=>recharge.validate(entry,'2026-11',[],{station:'LAX',account:'MU'}));
 assert.deepEqual(recharge.totals([entry],scope)[9].filter((_,i)=>i%4===0),[1,2,3,4]);
 const saved=sq.normalize({revision:2,entries:[{lines:[{role:'Supervisor',category:'ST',hours:3}],formats:{F23:{bold:true},N23:{align:'right'}}}]});
 assert.equal(saved.entries[0].formats.J23.bold,true);assert.equal(saved.entries[0].formats.R23.align,'right');assert.deepEqual(sq.normalize(saved),saved);
});

test('download retains original package styles, protection, merges, row sizes and page setup while calculating all four roles',async()=>{
 const entries=[entry,{day:9,flight:'SQ37',fields:{},lines:[{row:59,name:'Legacy overflow',role:'Agent',category:'ST',hours:2}]}];
 const file=await sq.exportWorkbook('2026-11',entries,{},fields,{},{}),book=new Excel.Workbook();await book.xlsx.load(file);
 const summary=book.getWorksheet('SUMMARY');assert.equal(summary.getCell('C4').value,'SQ - LAX');assert.equal(summary.getCell('C5').value,'11/2026');assert.equal(summary.getCell('C20').result,3);assert.equal(summary.getCell('G20').result,2);assert.equal(summary.getCell('K20').result,3);assert.equal(summary.getCell('O20').result,4);
 assert.equal(book.getWorksheet('9').getCell('Q9').value,'SQ37');assert.equal(book.getWorksheet('9').getCell('T9').value,'15:20');assert.equal(book.getWorksheet('9-3').getCell('B23').value,2);assert.equal(summary.getCell('C45').result,3);assert.equal(book.worksheets.length,34);
 const original=await Zip.loadAsync(await fs.readFile(sq.templatePath)),output=await Zip.loadAsync(file);
 for(const name of Object.keys(original.files).filter(name=>!original.files[name].dir&&!name.startsWith('xl/worksheets/')&&!['xl/workbook.xml','xl/_rels/workbook.xml.rels','[Content_Types].xml'].includes(name)))assert.equal(await output.file(name).async('base64'),await original.file(name).async('base64'),name);
 for(const name of ['xl/worksheets/sheet1.xml','xl/worksheets/sheet10.xml']){
  const before=await original.file(name).async('string'),after=await output.file(name).async('string');
  for(const tag of ['cols','mergeCells','pageMargins','pageSetup','sheetProtection']){const re=new RegExp('<'+tag+'\\b[^>]*(?:/>|>[\\s\\S]*?</'+tag+'>)');assert.equal(after.match(re)?.[0],before.match(re)?.[0],tag);}
  assert.deepEqual([...after.matchAll(/<row\b[^>]+>/g)].map(m=>m[0]),[...before.matchAll(/<row\b[^>]+>/g)].map(m=>m[0]));
 }
 assert.equal(book.getWorksheet('1').pageSetup.printArea,'A1:W74');
});

test('normal API exposes the SQ paper, saves CLC with revisions and downloads its XLSX',async()=>{
 const app=express();app.use(express.json());const db=new Database(':memory:');db.exec('CREATE TABLE has_reports(scope TEXT,kind TEXT,month TEXT,data TEXT,PRIMARY KEY(scope,kind,month))');
 const read=(scope,kind,month)=>{const row=db.prepare('SELECT data FROM has_reports WHERE scope=? AND kind=? AND month=?').get(JSON.stringify([scope.station,scope.account]),kind,month);return row?JSON.parse(row.data):{revision:0,values:{}};};
 recharge.register(app,{context:()=>({scope,employee:{position:'Duty Manager'}}),database:()=>db,read,key:s=>JSON.stringify([s.station,s.account]),handler:fn=>async(req,res)=>{try{await fn(req,res);}catch(e){res.status(e.status||400).json({error:e.message});}},template:async()=>({cells:{B5:{value:'1-5 NOV'}}}),live:{publish(){}}});
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));const base='http://127.0.0.1:'+server.address().port+'/has-report-api/rechargeable/2026-11';
 try{
  const initial=await(await fetch(base)).json();assert.deepEqual(initial.roles,sq.roles);assert.equal(initial.form.widths.length,23);assert.equal(initial.form.aliases.Q9,'M9');assert.equal(initial.form.cells.F21.value,'CLC');assert.equal(initial.form.rows,74);
  const {document,window}=parseHTML('<html><body><div id="report-editor"></div><div id="report-instructions"></div><div id="report-export"></div><div id="report-status"></div></body></html>');
  window.HTMLElement.prototype.showModal=function(){};window.HTMLElement.prototype.close=function(){this.remove();};
  let submitted;
  window.hasReportRequest=async(path,body)=>{if(body)submitted=body;return {...initial,entries:[entry],totals:sq.totals([entry])};};window.hasReportGrid={attach:()=>({destroy(){}})};window.hasReportAlignment={paint(){}};
  vm.runInNewContext(await fs.readFile('migration-runtime/has/public/has-recharge.js','utf8'),{window,document,structuredClone,CustomEvent:window.CustomEvent});await window.hasRecharge.open('2026-11');
  assert.equal(document.querySelectorAll('.recharge-summary thead tr')[1].children.length,16);assert.equal(document.querySelector('.recharge-summary tbody tr').children.length,18);
  const day=[...document.querySelectorAll('.recharge-summary tbody button')].find(button=>button.textContent==='9');await day.onclick();
  assert.equal(document.querySelector('[data-recharge-cell="F24"]').value,'2');assert.equal(document.querySelector('[data-recharge-cell="M9"]').value,'SQ37');assert.equal(document.querySelectorAll('[data-recharge-cell="M9"]').length,1);assert.equal(document.querySelector('[data-form-cell="Q9"] input').dataset.rechargeCell,'M9');assert(document.querySelector('[data-recharge-cell="R23"]'));assert(!document.querySelector('[data-recharge-cell="B59"]'));
  const newCharge=[...document.querySelectorAll('button')].find(button=>button.textContent==='+ New charge');await newCharge.onclick();document.querySelector('[data-recharge-cell="A23"]').value='New CLC';document.querySelector('[data-recharge-cell="F23"]').value='1.25';await document.querySelector('.recharge-dialog form').onsubmit({preventDefault(){}});assert.equal(submitted.entry.lines[0].role,'CLC');assert.equal(submitted.entry.lines[0].hours,1.25);
  const saved=await fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:0,entry})});assert.equal(saved.status,200);assert.equal((await saved.json()).sqFormatVersion,1);
  const stale=await fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:0,entry})});assert.equal(stale.status,409);
  const download=await fetch(base+'/export');assert.equal(download.status,200);assert.match(download.headers.get('content-disposition'),/SQ_Rechargeable_Hours_2026-11.xlsx/);const book=new Excel.Workbook();await book.xlsx.load(await download.arrayBuffer());assert.equal(book.getWorksheet('9').getCell('F24').value,2);
 }finally{await new Promise(resolve=>server.close(resolve));db.close();}
});
