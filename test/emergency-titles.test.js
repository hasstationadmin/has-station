import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),model=require('../migration-runtime/has/public/emergency-notification-model'),{fixture}=require('./personal-access-fixture.cjs');
const pdf=require('../migration-runtime/vendor/pdf-lib/pdf-lib');
test('each configurable call has a single allowed title; explicit selections override directory inference',()=>{const values={call4Name:'Example Manager'},directory=[{name:'Example Manager',position:'General Manager'}];const legacy=model.normalize(values,directory);assert.equal(legacy.call2Title,'Account Business Manager');assert.equal(legacy.call3Title,'Client Station Manager');assert.equal(legacy.call4Title,'General Manager');const chosen=model.normalize({...values,call2Title:'Sr. Supervisor',call3Title:'Duty Manager',call4Title:'Airport Operations Manager'},directory);assert.equal(model.titleFor(model.calls[1],chosen),'Sr. Supervisor');assert.equal(model.titleFor(model.calls[2],chosen),'Duty Manager');assert.equal(model.titleFor(model.calls[3],chosen,directory),'Airport Operations Manager');assert.deepEqual(model.titleFields.map(field=>field.options.length),[2,2,3]);});
async function pdfText(bytes){const {getDocument}=await import('../migration-runtime/vendor/pdfjs/pdf.mjs'),file=await getDocument({data:new Uint8Array(bytes),useSystemFonts:true}).promise,page=await file.getPage(1),content=await page.getTextContent();return {pages:file.numPages,text:content.items.map(item=>item.str+(item.hasEOL?'\n':'')).join('')};}
test('selected titles persist per account, reject invalid options, survive older clients and appear in PDF',async()=>{const f=await fixture();try{
 // Emergency contacts are edited from Duty Manager up; Supervisors may only view them.
 f.data.employees.push({id:'supervisor',name:'Supervisor Example',position:'Duty Manager',station:'LAX',account:'MU',loginId:'supervisor@example.test'});
 const path='/has-report-api/checklist/emergency-notification/content',before=await(await f.call(path,{as:'supervisor'})).json();
 const values={...Object.fromEntries(model.fields.map(field=>[field.key,field.key.endsWith('Phone')?'626-555-0100':'Example Contact'])),call2Title:'Sr. Supervisor',call3Title:'Duty Manager',call4Title:'General Manager'};
 const result=await f.call(path,{as:'supervisor',body:{revision:before.revision,values}});assert.equal(result.status,200);const saved=await result.json();
 const read=await(await f.call(path,{as:'supervisor'})).json();for(const field of model.titleFields)assert.equal(read.contacts[field.key],values[field.key]);
 assert.equal((await f.call(path,{as:'supervisor',body:{revision:saved.revision,values:{...values,call2Title:'All Managers'}}})).status,400);
 const same=await(await f.call(path,{as:'supervisor'})).json();assert.equal(same.revision,saved.revision);
 const legacyValues=Object.fromEntries(Object.entries(values).filter(([key])=>!key.endsWith('Title')));const oldClient=await f.call(path,{as:'supervisor',body:{revision:saved.revision,values:legacyValues}});assert.equal(oldClient.status,200);const retained=await oldClient.json();for(const field of model.titleFields)assert.equal(retained.values[field.key],values[field.key]);
 const other=await(await f.call(path,{as:'owner',scope:f.data.accounts[1]})).json();assert.equal(other.contacts.call2Title,'Account Business Manager');
 const exported=await f.call('/has-report-api/checklist/emergency-notification/export',{as:'supervisor'});assert.equal(exported.status,200);const doc=await pdfText(await exported.arrayBuffer()),text=doc.text;assert.equal(doc.pages,1);
 assert.match(text,/2nd CALL: Sr\. Supervisor/);assert.match(text,/3rd CALL: Duty Manager/);assert.match(text,/4th CALL: General Manager/);assert(!text.includes('Account Business Manager or Sr. Supervisor'));assert(!text.includes('Client Station Manager/Duty Manager'));
 }finally{await f.close();}});
test('the PDF keeps the one-page SAF-ENP-001 form with every contact, including long and accented names',async()=>{
 const {exportPdf}=require('../migration-runtime/has/server/emergencyNotificationPdf');
 const values={...Object.fromEntries(model.fields.map(field=>[field.key,field.key+' value'])),call2Name:'\u0160 '+'Long Name '.repeat(15).trim()};
 const {pages,text}=await pdfText(await exportPdf(values));assert.equal(pages,1);
 for(const expected of ['SAF-ENP-001','Author: Safety Manager','Emergency Notification Procedure','Note: All BMs must update all information as a part of HAS audit','*1st CALL: Airport Police','7th CALL: VP of Human Resources','they are NOT to talk','9th \u201cHallmark Incident / Occurrence Report\u201d'])assert(text.includes(expected),expected);
 for(const value of Object.values(values))assert(text.includes(value),value);
});
