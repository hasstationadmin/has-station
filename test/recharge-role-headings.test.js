import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
const require=createRequire(import.meta.url),recharge=require('../migration-runtime/has/server/hasRecharge');
const roles=['Agent','Supervisor','Duty Manager'],cats=['ST','T5','DT','TRAIN'],scope={station:'LAX',account:'MU'};
function load(){
 const {document,window}=parseHTML('<html><body></body></html>');
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/has-recharge-details.js','utf8'),{window,document});
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/has-recharge-ek.js','utf8'),{window,document,structuredClone,CustomEvent:window.CustomEvent});
 return {document,window};
}
test('daily charge form lets Agent, Supervisor and Duty Manager headings be edited and saved to the month labels',async()=>{
 const {window}=load(),calls=[];let dirty=0;
 const state={scope,month:'2026-12',roleLabels:[...roles]};
 const result=window.hasRechargeEk.grid({state,entry:{day:15,lines:[],fields:{}},editable:true,roles,cats,onDirty:()=>dirty++,isBusy:()=>false,onRoleLabel:async(i,value)=>{calls.push([i,value]);state.roleLabels=[...state.roleLabels];state.roleLabels[i]=value;return state.roleLabels;}});
 const headings=[...result.table.querySelectorAll('[data-role-heading]')];
 assert.deepEqual(headings.map(e=>e.value),roles);
 headings[1].value='Ramp Lead';headings[1].dispatchEvent(new window.Event('input',{bubbles:true}));headings[1].dispatchEvent(new window.Event('change',{bubbles:true}));
 await new Promise(r=>setTimeout(r,0));
 assert.deepEqual(calls,[[1,'Ramp Lead']]);assert.equal(dirty,0,'editing a heading does not mark the charge unsaved');
 assert.equal(headings[1].value,'Ramp Lead');
 assert(result.table.querySelectorAll('.recharge-mobile-role[data-role-index="1"]').length>0);
 assert([...result.table.querySelectorAll('.recharge-mobile-role[data-role-index="1"]')].every(e=>e.textContent==='Ramp Lead'));
 assert.equal(result.table.querySelector('[data-total-key="1:T5"]').dataset.totalLabel,'Ramp Lead · T5');
 headings[2].value='   ';headings[2].dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(headings[2].value,'Duty Manager');assert.equal(calls.length,1,'blank headings are not saved');
});
test('headings stay plain text without an editor callback or when read-only',()=>{
 const {window}=load(),state={scope,month:'2026-12',roleLabels:[...roles]};
 for(const options of [{editable:true},{editable:false,onRoleLabel:async()=>roles}]){const result=window.hasRechargeEk.grid({state,entry:{day:15,lines:[],fields:{}},roles,cats,onDirty(){},isBusy:()=>false,...options});assert.equal(result.table.querySelectorAll('[data-role-heading]').length,0);}
});
test('Excel and print daily sheets use edited headings and keep the original wording for defaults',async()=>{
 const entry={id:'one',day:15,flight:'MU586/MU583',reason:'',fields:{},rows:[],lines:[{row:23,name:'NORMA',role:'Agent',category:'T5',hours:1.25}]};
 let book=await recharge.workbook('2026-12',scope,[entry],{},['Agent','Ramp Lead','Station Manager']);
 let sheet=book.getWorksheet('15');assert.equal(sheet.getCell('B21').value,'AGENT');assert.equal(sheet.getCell('F21').value,'Ramp Lead');assert.equal(sheet.getCell('J21').value,'Station Manager');
 book=await recharge.workbook('2026-12',scope,[entry],{},['AGENT','SUPERVISOR','DUTY MANAGER']);
 sheet=book.getWorksheet('15');assert.equal(sheet.getCell('F21').value,'FLIGHT CONTROL / SUPERVISOR / BAGROOM');assert.equal(sheet.getCell('J21').value,'BUSINESS MANAGER');
});
