import {createRequire} from 'node:module';
import test from 'node:test';import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{fixture}=require('./personal-access-fixture.cjs'),personal=require('../migration-runtime/has/server/personalAccess');
const KEY='pbb.modifyFlights',MU={station:'LAX',account:'MU'},QF={station:'LAX',account:'QF'};
async function setup(t){
 const f=await fixture();t.after(()=>f.close());
 for(const [id,position] of [['lead','Lead'],['sup','Supervisor'],['duty','Duty Manager']])f.data.employees.push({id,name:id,position,...MU,loginId:id+'@example.test'});
 const pair=(scope,arrival)=>({id:scope.account,...scope,inbound:{flightNo:arrival,days:[3],time:'0700'},outbound:{flightNo:'',days:[]}});
 f.db.prepare('UPDATE has_pbb_schedule SET data=?').run(JSON.stringify({revision:1,pairs:[pair(MU,'MU583'),pair(QF,'QF93')]}));
 const off=async(as,scope=MU)=>(await f.call('/has-pbb-api/dashboard/flight-off',{as,body:{...scope,date:'2026-11-11',type:'arrival',flightNo:scope===MU?'MU583':'QF93',reason:'direct'}})).status;
 const days=(as,scope=MU)=>f.call('/has-pbb-api/dashboard/flight-days?month=2026-11&'+new URLSearchParams(scope),{as});
 const context=async as=>(await f.call('/has-pbb-api/context?'+new URLSearchParams(MU),{as})).json();
 return {...f,off,days,context};
}
test('Modify Flights is in the permission pool, on by default from Supervisor up, also for role defaults saved before it existed',async t=>{
 const f=await setup(t),view=f.access.view();
 assert.equal(view.features.find(item=>item.key===KEY).label,'Modify Flights');
 const old=Object.fromEntries(personal.registry.filter(item=>item.key!==KEY).map(item=>[item.key,false]));
 for(const role of ['Lead','Supervisor'])f.db.prepare('INSERT INTO personal_role_defaults VALUES(?,?,?,?,?)').run(role,1,JSON.stringify({schemaVersion:1,permissions:{...old,'pbb.access':true}}),'old','old');
 for(const [role,expected] of [['Agent',false],['Lead',false],['Supervisor',true],['Senior Supervisor',true],['Duty Manager',true],['Business Manager',true],['General Manager',true]])assert.equal(f.access.roleState(role).roleDefaults[KEY],expected,role);
 assert.equal(await f.off('sup'),200);assert.equal(await f.off('lead'),403);assert.equal(await f.off('duty'),200);
});
test('a personal grant lets a Lead change flights of that account only, without the rest of Config',async t=>{
 const f=await setup(t);
 assert.equal(await f.off('lead'),403);assert.equal((await f.context('lead')).canModifyFlights,false);assert.equal((await f.days('lead')).status,403);
 f.save('lead',[{...MU,feature:KEY,effect:'allow'}]);
 assert.equal(await f.off('lead'),200);assert.equal(await f.off('lead',QF),403);assert.equal((await f.days('lead',QF)).status,403);
 const reply=await f.days('lead');assert.equal(reply.status,200);assert.equal((await reply.json()).canMarkFlights,true);
 const context=await f.context('lead');assert.equal(context.canModifyFlights,true);assert.equal(context.canConfigure,false);
 assert.equal((await f.call('/has-pbb-api/dashboard/config?'+new URLSearchParams(MU),{as:'lead'})).status,403);
});
test('a personal block or a role default takes Modify Flights away and leaves flight configuration as it was',async t=>{
 const f=await setup(t);
 f.save('sup',[{...MU,feature:KEY,effect:'deny'}]);
 assert.equal(await f.off('sup'),403);const reply=await f.days('sup');assert.equal(reply.status,200);assert.equal((await reply.json()).canMarkFlights,false);
 assert.equal((await f.context('sup')).canConfigure,true);
 const state=f.access.roleState('Duty Manager');f.access.saveRole({role:'Duty Manager',revision:state.revision,registryVersion:personal.VERSION,permissions:{[KEY]:false}},{uid:'owner',email:'lake@mu.com'});
 assert.equal(await f.off('duty'),403);assert.equal(await f.off('owner'),200);
});
