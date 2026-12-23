import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{fixture}=require('./personal-access-fixture.cjs');
const checklists=require('../migration-runtime/has/server/hasChecklists'),policy=require('../migration-runtime/has/public/employee-permissions'),personal=require('../migration-runtime/has/server/personalAccess');
const endpoint='/has-report-api/checklist';
const ids=['emergency-notification','bomb-threat','incident-occurrence'];
test('default Checklist access is Supervisor and above; lower, disabled and HQ roles are denied',()=>{
 policy.configureRoles({});policy.configurePersonal(null);
 const positions=require('../migration-runtime/has/public/employee-positions').groups[0].positions;
 for(const position of positions)assert.equal(checklists.allowed({position,station:'SFO',account:'AM'}),!['Agent','Lead'].includes(position),position);
 assert.equal(checklists.allowed({position:'Supervisor',station:'SFO',account:'AM',accountDisabled:true}),false);
 assert.equal(checklists.allowed({position:'President',station:'HQ',account:'HQ'}),false);
 assert.deepEqual(checklists.items.map(item=>item.id),ids);
 const item=personal.registry.find(feature=>feature.key==='checklist.supervisor');assert.equal(item.group,'Checklist');assert.equal(item.label,'View & Edit');
});
test('all Checklist reads, exports and emergency writes enforce access; exactly the three Safety forms remain',async()=>{
 const f=await fixture();try{
 const supervisor={id:'supervisor',name:'Supervisor Example',position:'Supervisor',station:'LAX',account:'MU',loginId:'supervisor@example.test'};f.data.employees.push(supervisor,{...supervisor,id:'duty',position:'Duty Manager',loginId:'duty@example.test'});
 for(const path of [endpoint,endpoint+'/bomb-threat/preview',endpoint+'/bomb-threat/export',endpoint+'/incident-occurrence/preview',endpoint+'/incident-occurrence/export',endpoint+'/emergency-notification/content',endpoint+'/emergency-notification/export']){
 assert.equal((await f.call(path,{as:null})).status,401,path);
 // Every employee may view the Emergency Notification Procedure, so the list opens for an Agent but holds only that form.
 assert.equal((await f.call(path,{as:'agent'})).status,path===endpoint||path.includes('emergency-notification')?200:403,path);
 }
 assert.deepEqual((await(await f.call(endpoint,{as:'agent'})).json()).categories.flatMap(c=>c.items.map(i=>i.id)),['emergency-notification']);
 assert.equal((await f.call(endpoint+'/emergency-notification/content',{as:'agent',body:{revision:0,values:{}}})).status,403);
 const context=await(await f.call('/has-report-api/context',{as:'supervisor'})).json();assert.equal(context.canChecklist,true);
 const list=await(await f.call(endpoint,{as:'supervisor'})).json();assert.deepEqual(list.categories.map(c=>c.name),['SAFETY']);assert.deepEqual(list.categories[0].items.map(i=>i.id),ids);assert.equal(list.categories[0].items[0].canEdit,false);
 for(const id of ['bomb-threat','incident-occurrence']){const response=await f.call(endpoint+'/'+id+'/export',{as:'supervisor'});assert.equal(response.status,200);assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0,5).toString(),'%PDF-');}
 for(const id of ['concentra','lax-reliant','ca-mpn'])assert.equal((await f.call(endpoint+'/'+id+'/export',{as:'supervisor'})).status,404);
 const path=endpoint+'/emergency-notification/content',content=await(await f.call(path,{as:'supervisor'})).json();
 const values=Object.fromEntries(content.fields.map(field=>[field.key,field.key.endsWith('Phone')?'555-0100':'Example Contact']));
 const saved=await f.call(path,{as:'duty',body:{revision:content.revision,values}});assert.equal(saved.status,200);
 assert.equal((await f.call(path,{as:'duty',body:{revision:content.revision,values}})).status,409);
 const exported=await f.call(endpoint+'/emergency-notification/export',{as:'supervisor'});assert.equal(exported.status,200);assert.equal(Buffer.from(await exported.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
 }finally{await f.close();}
});
test('permission pool grants and denials control Checklist independently per account',async()=>{
 const f=await fixture();try{
 const scope=f.data.accounts[0],other=f.data.accounts[2];
 f.save('agent',[{...scope,feature:'checklist.supervisor',effect:'allow'}],[scope,other]);
 const listed=async options=>(await(await f.call(endpoint,{as:'agent',...options})).json()).categories.flatMap(c=>c.items.map(i=>i.id));
 assert.deepEqual(await listed({}),ids);
 assert.deepEqual(await listed({scope:other}),['emergency-notification']);assert.equal((await f.call(endpoint+'/bomb-threat/export',{as:'agent',scope:other})).status,403);
 const ctx=await(await f.call('/has-report-api/context',{as:'agent',scope:other})).json();assert.equal(ctx.canChecklist,false);
 f.save('agent',[{...scope,feature:'checklist.supervisor',effect:'deny'}],[scope,other]);
 assert.deepEqual(await listed({}),['emergency-notification']);assert.equal((await f.call(endpoint+'/bomb-threat/export',{as:'agent'})).status,403);
 assert.equal((await f.call(endpoint+'/emergency-notification/content',{as:'agent',body:{revision:0,values:{}}})).status,403);
 }finally{await f.close();}
});

