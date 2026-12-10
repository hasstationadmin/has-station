import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{fixture}=require('./personal-access-fixture.cjs');
const {registerMuSubmissionPilot}=require('../migration-runtime/has/server/muReportSubmission');
const items=require('../migration-runtime/has/public/has-pbb-data');
const lax=account=>({station:'LAX',account}),month='2026-11';

test('OPS and CBS have no DA entry or submission but retain WWH and Finance review',async()=>{
 const f=await fixture();f.data.accounts.push(lax('OPS'),lax('CBS'));
 const pilot=registerMuSubmissionPilot(f.app,{reports:f.reports,employees:f.employees,autoStart:false});
 try{for(const account of ['OPS','CBS']){
  const scope=lax(account),base='/has-report-api/submission-pilot/'+account+'/'+month;
  const context=await (await f.call('/has-report-api/context',{scope})).json();assert.equal(context.permissions.da,false);assert.equal(context.permissions.wwh,true);
  assert.equal((await f.call('/has-report-api/da/'+month,{scope})).status,403);
  const state=await (await f.call(base+'/state',{scope})).json();assert.equal(state.includesDA,false);assert.equal(state.weeks[0].da.allowed,false);
  assert.equal((await f.call(base+'/mark',{scope,body:{kind:'da',week:1,checked:true,revision:state.revision}})).status,403);
  const submission=await f.call(base+'/mark',{scope,body:{kind:'wwh',week:1,checked:true,revision:state.revision}});assert.equal(submission.status,200,await submission.clone().text());
  const received=(await (await f.call('/finance-api/accounts?station=LAX&month='+month+'&week=1')).json()).accounts.find(a=>a.code===account);
  assert.equal(received.reports.da.applicable,false);assert.equal(received.reports.da.state,'not-applicable');assert.ok(received.reports.wwh.version);
 }assert.equal((await (await f.call('/has-report-api/context',{scope:lax('MU')})).json()).permissions.da,true);
 }finally{pilot.close();await f.close();}
});

test('An OPS employee must select a destination and keeps their signature on the selected account’s PDF',async()=>{
 const f=await fixture({pbbBuildPdf:async r=>Buffer.from('PDF for '+r.station+'/'+r.account)});
 f.data.accounts.push(lax('OPS'),lax('EK'));f.data.employees.push({id:'ops',name:'Example OPS employee',position:'Agent',...lax('OPS'),loginId:'ops@example.test'});
 const base='/has-pbb-api/records',body={role:'spotter',type:'departure',flightNo:'EK216',gate:'131',bridge:'L1',account:'OPS'},as='ops',selected='?station=LAX&account=EK';
 try{
  assert.equal((await f.call(base,{as,body})).status,400);
  // OPS itself is not a PBB destination, so choosing it is refused as an unassigned account.
  assert.equal((await f.call(base+'?station=LAX&account=OPS',{as,body})).status,403);
  assert.equal((await f.call(base+'?station=LAX&account=INVALID',{as,body})).status,403);
  let res=await f.call(base+selected,{as,scope:lax('OPS'),body});assert.equal(res.status,201,await res.clone().text());const record=await res.json();assert.equal(record.account,'EK');assert.equal(record.createdBy,'ops');
  assert.equal((await f.call(base+'/'+record.id+'?station=LAX&account=MU',{as})).status,403);
  record.ready.spotter=true;record.signatures.driver={employeeId:'test-driver',name:'Test Driver',at:record.createdAt};
  for(const item of items.filter(x=>items.applies(x,record)&&x.type==='departure'&&x.role==='spotter'&&x.phase==='pre'))record.answers.spotter[item.id]=true;
  f.db.prepare('UPDATE has_pbb_records SET data=? WHERE id=?').run(JSON.stringify(record),record.id);
  res=await f.call(base+'/'+record.id+selected,{as,body:{role:'spotter',action:'sign',revision:record.revision,strokes:[[[.1,.1],[.2,.2]]]}});assert.equal(res.status,200,await res.clone().text());const signed=await res.json();assert.ok(signed.completedAt);assert.equal(signed.signatures.spotter.employeeId,'ops');assert.equal(signed.account,'EK');
  await f.pbb.deliver(record.id);
  res=await f.call(base+'/'+record.id+'/pdf'+selected,{as});assert.equal(res.status,200,await res.clone().text());assert.equal(await res.text(),'PDF for LAX/EK');
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM has_pbb_records WHERE account=?').get('OPS').n,0);
 }finally{await f.close();}
});
