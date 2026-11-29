import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{fixture}=require('./personal-access-fixture.cjs');
const {createPilot}=require('../migration-runtime/has/server/muReportSubmission');
const {createNotificationCenter}=require('../migration-runtime/has/server/notificationCenter');
const {render,brandMime}=require('../migration-runtime/has/server/emailTemplate');
const month='2026-11',scope={station:'LAX',account:'MU'};

test('Finance returns the exact reporting week to its Business Manager and accepts a new version',async()=>{
 const delivered=[],f=await fixture({revisionSend:async m=>{delivered.push(m);return 'ack';}}),p=createPilot({source:f.reports.financeSource});
 const {store}=f.finance,mark=body=>p.mark(month,{revision:p.revision(month),...body},'lake@mu.com');
 f.data.employees.push({id:'manager',name:'Example Manager',position:'Business Manager',station:'LAX',account:'QF',additionalAccounts:[scope],companyEmail:'manager@example.test'},{id:'wrong',name:'Other Manager',position:'Business Manager',station:'LAX',account:'QF',companyEmail:'other@example.test'});
 f.data.employees.push({id:'duty-mu',name:'Duty Manager',position:'Duty Manager',...scope,companyEmail:'duty-mu@example.test'},{id:'duty-qf',name:'Other Duty',position:'Duty Manager',station:'LAX',account:'QF',companyEmail:'duty-qf@example.test'});
 const inbox=createNotificationCenter({db:f.db,employees:f.employees,profiles:f.profiles});
 try{
  await mark({kind:'wwh',week:1,checked:true});
  const first=store.report(scope,month,'wwh').versions[0];
  await mark({kind:'wwh',week:2,checked:true});
  store.review(first.id,'reviewed','','Finance',0);
  const route='/finance-api/versions/'+first.id+'/request-revision',reason='Please correct actual AE hours <REG>.';
  assert.equal((await f.call(route,{body:{reason:' ',expectedEvent:1}})).status,400);
  assert.equal((await f.call(route,{as:'agent',body:{reason,expectedEvent:1}})).status,403);
  assert.equal((await f.call(route,{headers:{'X-Test-Preview':'1'},body:{reason,expectedEvent:1}})).status,403);
  const reply=await f.call(route,{body:{reason,expectedEvent:1}});assert.equal(reply.status,200,await reply.clone().text());
  const result=await reply.json();assert.deepEqual(result.delivery,{total:1,sent:1,pending:0,cancelled:0});
  assert.equal((await (await f.call(route,{body:{reason,expectedEvent:1}})).json()).id,result.id);
  assert.equal(delivered.length,1);assert.deepEqual(delivered[0].cc,['duty-mu@example.test']);assert.equal(delivered[0].to,'manager@example.test');assert.match(delivered[0].url,/kind=wwh&month=2026-11&station=LAX&account=MU/);
  assert.match(render(delivered[0]),/actual AE hours &lt;REG&gt;/);
  const notices=inbox.messages({uid:'manager'}).messages;assert.equal(notices.length,1);assert.match(notices[0].body,/correct actual AE hours/);assert.equal(inbox.messages({uid:'wrong'}).messages.length,0);
  assert.equal(inbox.readMessages({uid:'wrong'},{ids:[notices[0].id]}).messages.length,0);
  assert.equal(inbox.messages({uid:'manager'}).messages[0].readAt,null);
  assert.ok(inbox.readMessages({uid:'manager'},{ids:[notices[0].id]}).messages[0].readAt);
  const view=await p.state(month);assert.equal(view.weeks[0].wwh.revisionRequest.notes,reason);assert.equal(view.weeks[0].wwh.locked,false);assert.equal(view.weeks[1].wwh.revisionRequested,false);
  assert.equal((await f.call('/finance-api/versions/'+first.id+'/reviewed',{body:{reviewed:true,expectedEvent:2}})).status,409);
  await assert.rejects(mark({kind:'wwh',week:1,checked:false}),{status:409});
  await mark({kind:'wwh',week:1,checked:true});
  const revised=store.report(scope,month,'wwh').versions.at(-1);assert.equal(revised.number,3);assert.equal(revised.reportingPeriod.week,1);assert.equal(revised.status,'pending');assert.equal(store.withdrawn(first.id),false);
  assert.equal((await p.state(month)).weeks[0].wwh.revisionRequested,false);assert.equal(inbox.messages({uid:'manager'}).messages.length,0);
  assert.equal((await f.call(route,{body:{reason,expectedEvent:2}})).status,409);
 }finally{p.close();await f.close();}
});

test('Shared email design preserves the plaintext and an existing attachment',()=>{
 const raw=['Subject: Example','MIME-Version: 1.0','Content-Type: multipart/mixed; boundary="attachment"','','--attachment','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from('Original <body>').toString('base64'),'--attachment','Content-Type: application/pdf','Content-Transfer-Encoding: base64','','JVBERg==','--attachment--'].join('\r\n');
 const branded=brandMime(raw);assert.match(branded,/multipart\/alternative/);assert.match(branded,/Content-Type: application\/pdf\r\nContent-Transfer-Encoding: base64\r\n\r\nJVBERg==/);
 const html=Buffer.from(branded.split('Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n')[1].split('\r\n--')[0].replace(/\s/g,''),'base64').toString();assert.match(html,/OPERATIONS PLATFORM/);assert.match(html,/Original &lt;body&gt;/);
});
