import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {parseHTML} from 'linkedom';
import express from 'express';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url),defaults=require('../migration-runtime/has/server/hasReportDefaults');
test('Terrific Ten API defaults follow selected account and keep saved Issued By values',async()=>{
 const db=new Database(':memory:'),scope={station:'LAX',account:'EK'},viewer={id:'viewer',name:'Viewer',position:'Business Manager',station:'LAX',account:'MU',additionalAccounts:[scope],reportAdmin:true};
 const employees={db,get:()=>({accounts:[{station:'LAX',account:'MU'},scope],employees:[viewer,{id:'ek',name:'EK Manager',position:'Business Manager',...scope}]})};const app=express();app.use(express.json());
 const service=require('../migration-runtime/has/server/hasReports').registerHasReports(app,{employees,profiles:{linked:()=>viewer},authenticate:async()=>({uid:'viewer',email:'viewer@example.test'}),reportDb:db});const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 try{const response=await fetch('http://127.0.0.1:'+server.address().port+'/has-report-api/terrific/2026-11',{headers:{'X-Workspace-Account':JSON.stringify(scope)}});const body=await response.json();assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.defaults.issuedBy,'EK Manager');
 db.prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(JSON.stringify(['LAX','EK']),'terrific','2026-11',JSON.stringify({revision:1,values:{E3:'Manually entered'}}));const saved=await (await fetch('http://127.0.0.1:'+server.address().port+'/has-report-api/terrific/2026-11',{headers:{'X-Workspace-Account':JSON.stringify(scope)}})).json();assert.equal(saved.cells.E3.value,'Manually entered');assert.equal(saved.defaults.issuedBy,'EK Manager');
 }finally{service.close();await new Promise(resolve=>server.close(resolve));db.close();}
});
test('Terrific Ten selects the account Business Manager, supports assigned accounts and leaves missing or ambiguous managers blank',()=>{
 const rows=[{name:'MU Manager',position:'Business Manager',station:'LAX',account:'MU'},{name:'EK Manager',position:'Business Manager',station:'LAX',account:'EK',additionalAccounts:[{station:'LAX',account:'OZ'}]}];
 assert.equal(defaults.issuedBy(rows,{station:'LAX',account:'EK'}),'EK Manager');assert.equal(defaults.issuedBy(rows,{station:'LAX',account:'MU'}),'MU Manager');assert.equal(defaults.issuedBy(rows,{station:'LAX',account:'SQ'}),'');assert.equal(defaults.issuedBy(rows,{station:'LAX',account:'OZ'}),'EK Manager');assert.equal(defaults.issuedBy([...rows,{...rows[1],name:'Other Manager'}],{station:'LAX',account:'EK'}),'');
});
for(const account of ['EK','SQ','3U','MU'])test(account+' compact details save all flight fields, legacy notes, names, remarks and hours',async()=>{
 const {window,document}=parseHTML('<html><head></head><body><div id="report-editor"></div><div id="report-instructions"></div><div id="report-export"></div><div id="report-status"></div></body></html>');window.HTMLElement.prototype.showModal=function(){};window.HTMLElement.prototype.close=function(){};
 const roles=account==='EK'?['Manager','Duty Manager','Supervisor','Lead','Lounge','CSA']:['Agent','Supervisor','Duty Manager'],cats=['ST','T5','DT','TRAIN'];
 const fields=['B9','F9','I9','M9','P9','S9','B10','F10','I10','M10','P10','S10','B12','F12','I12','M12','P12','S12','B13','F13','I13','M13','P13','S13','A17','A18','A19'];
 const entry={id:'entry',day:1,flight:account+'215',fields:Object.fromEntries(fields.map((a,i)=>[a,'value-'+i])),reason:'First line\nSecond line',rows:[{row:23,name:'Person',reason:'Row note'}],lines:[{row:23,name:'Person',role:roles[0],category:'ST',hours:3.5,reason:'Row note'}]};
 const state={scope:{station:'LAX',account},month:'2026-11',roles,roleLabels:roles,entries:[entry],revision:1,periods:[{label:'1-30'}],totals:{},form:{fields,widths:Array(19).fill(8),merges:[],aliases:{},cells:{},rows:71,heights:Array(71).fill(12)}};let captured;
 window.hasReportRequest=async(url,body)=>{if(body)captured=body.entry;return structuredClone(state);};window.hasReportGrid={attach:()=>({destroy(){},record(){}})};window.hasReportAlignment={paint(){}};
 const context=vm.createContext({window,document,structuredClone,CustomEvent:window.CustomEvent,Event:window.Event,confirm:()=>true});
 for(const file of ['has-recharge-details.js','has-recharge-ek.js','has-recharge.js'])vm.runInContext(fs.readFileSync('migration-runtime/has/public/'+file,'utf8'),context);
 await window.hasRecharge.open('2026-11');assert.equal(document.getElementById('report-status').textContent,'No charges yet.');await document.querySelector('.recharge-summary tbody button').onclick();
 const dialog=document.querySelector('.recharge-dialog');assert.equal(dialog.querySelectorAll('.recharge-details-flight').length,4);assert.equal(dialog.querySelectorAll('[data-recharge-cell="F7"]').length,1);const reason=dialog.querySelector('textarea[data-recharge-cell="A16"]');assert.ok(reason);assert.equal(reason.value,entry.reason);assert.equal(dialog.querySelectorAll('.recharge-details [data-recharge-cell]').length,26);
 await dialog.querySelector('form').onsubmit({preventDefault(){}});assert.ok(captured);assert.deepEqual(JSON.parse(JSON.stringify(captured.fields)),entry.fields);assert.equal(captured.reason,entry.reason);assert.equal(captured.lines[0].hours,3.5);assert.equal(captured.lines[0].name,'Person');assert.equal(captured.lines[0].reason,'Row note');
});
test('DA marks only missing cells and adds no guide panel or dimming',()=>{
 const {window,document}=parseHTML('<html><body><div id="editor"><table data-kind="da"><tbody><tr><td data-cell="D6"><input data-cell-input="D6"></td><td data-cell="F6"><input data-cell-input="F6"></td><td data-cell="L6"><input data-cell-input="L6"></td></tr></tbody></table></div></body></html>');const ctx=vm.createContext({window,document,globalThis:window});for(const file of ['has-report-math.js','has-da-guide.js'])vm.runInContext(fs.readFileSync('migration-runtime/has/public/'+file,'utf8'),ctx);
 const model={kind:'da',days:[{day:1,start:6,end:6}],cells:{C6:{value:'MU583'},D6:{value:'777'},E6:{value:'10:00'},F6:{value:''},L6:{value:''}}},editor=document.getElementById('editor');window.hasDaGuide.refresh(model,editor);assert.equal(editor.querySelectorAll('.da-missing').length,2);assert.ok(editor.querySelector('[data-cell="F6"]').classList.contains('da-missing'));assert.deepEqual(JSON.parse(JSON.stringify(window.hasDaGuide.assess(model).sharedMissing)),[{address:'L6',label:'# Flights'}]);assert.equal(document.querySelector('.da-guide'),null);assert.equal(editor.classList.contains('da-guiding'),false);model.cells.F6.value='09:50';window.hasDaGuide.refresh(model,editor);assert.equal(editor.querySelectorAll('.da-missing').length,1);model.cells.L6.value=1;window.hasDaGuide.refresh(model,editor);assert.equal(editor.querySelectorAll('.da-missing').length,0);
});
