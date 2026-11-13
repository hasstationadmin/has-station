import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {parseHTML} from 'linkedom';
test('department toolbar sends only the selected account and shows its compact submission status',async()=>{
 const {document,window}=parseHTML('<html><body><div id="report-editor"></div><div id="report-instructions"></div><div id="report-export"></div><div id="report-status"></div></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._value||'';},set(v){this._value=v;}});
 const sent=[],submissions={};let attached=0;
 window.hasReportRequest=async(path,body)=>{const target=new URL('https://example.test'+path).searchParams.get('targetAccount');
  if(path.includes('/submit')){sent.push({target,revision:body.revision});submissions[target]={status:'sent',revision:1,at:'2026-11-13T20:00:00Z',by:'Test',target};return {departmentSubmission:submissions[target],message:'Sent '+target};}
  if(body)return {revision:2};
  return {month:'2026-11',scope:{station:'LAX',account:'CBS',rechargeAccount:target},departmentAccounts:['CI','MU'],departmentSubmission:submissions[target]||null,entries:[],totals:{},revision:1,summaryFormats:{}};
 };
 window.hasReportGrid={attach:()=>({destroy(){}})};window.hasReportAlignment={paint(){}};window.muSubmissionPilot={hide(){},attach(){attached++;}};
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/has-recharge.js','utf8'),{window,document,structuredClone});
 await window.hasRecharge.open('2026-11');
 let controls=document.querySelector('.recharge-department-controls');assert.equal(controls.querySelector('select').value,'CI');assert.equal(controls.querySelector('button').textContent,'Send');assert(!document.body.textContent.includes('Previous combined report'));assert.equal(attached,0);
 assert.equal(document.querySelector('.recharge-submission-state').textContent,'Not sent');
 controls.querySelector('select').value='MU';await controls.querySelector('select').onchange();controls=document.querySelector('.recharge-department-controls');await controls.querySelector('button').onclick();
 assert.deepEqual(sent,[{target:'MU',revision:1}]);assert.equal(document.querySelector('.recharge-submission-state').textContent,'Sent');assert(document.querySelector('.recharge-submission-dashboard').textContent.includes('Last sent:'));
 const flight=document.querySelector('[data-day-flight="1"]');flight.value='MU586';flight.dispatchEvent(new window.Event('change'));await new Promise(resolve=>setImmediate(resolve));assert.equal(document.querySelector('.recharge-submission-state').textContent,'Changes not sent');
 controls.querySelector('select').value='CI';await controls.querySelector('select').onchange();assert.equal(document.querySelector('.recharge-submission-state').textContent,'Not sent');assert.equal(sent.length,1);
 assert.equal(document.querySelector('.recharge-department-toolbar').nextElementSibling.className,'recharge-submission-dashboard');
});
