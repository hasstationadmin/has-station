import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),Database=require('better-sqlite3'),express=require('express');
const {createEmployeeStore}=require('../migration-runtime/has/server/employees');
const personal=require('../migration-runtime/has/server/personalAccess');
const scope={station:'LAX',account:'MU'},other={station:'LAX',account:'QF'},actor={uid:'owner',email:'lake@mu.com'};
function fixture(t,position){
 const db=new Database(':memory:'),flags={attach:false,detach:false,spotter:false};
 const store=createEmployeeStore(db,{importCatalog:false,seed:[{id:'one',name:'One',loginId:'one@example.test',position,...scope,...flags},{id:'two',name:'Two',loginId:'two@example.test',position:'Agent',...other,...flags}]});
 const access=personal.registerPersonalAccess(express(),{employees:store,profiles:{linked:()=>null},authenticate:async()=>actor});
 t.after(()=>{access.close();db.close();});
 const find=()=>store.get().employees.find(row=>row.id==='one');
 const grant=rules=>{const state=access.state('one');access.save({id:'one',revision:state.revision,employeeVersion:state.employeeVersion,registryVersion:personal.VERSION,accounts:state.accounts,rules:rules.map(rule=>({...scope,...rule}))},actor);};
 const change=values=>{const data=store.get();store.save({revision:data.revision,employees:data.employees.map(row=>row.id==='one'?{...row,...values}:row)},actor);};
 const allowed=key=>access.decision(find(),key,scope);
 return {store,access,grant,change,allowed,find};
}
const rules=[{feature:'pbb.dashboard',effect:'allow'},{feature:'pbb.id',effect:'deny'}];
test('a promotion keeps personal grants and blocks active and records the change',t=>{
 const f=fixture(t,'Lead');f.grant(rules);f.change({position:'Supervisor'});
 assert.equal(f.access.state('one').needsReview,false);
 assert.equal(f.allowed('pbb.access'),true);assert.equal(f.allowed('pbb.dashboard'),true);assert.equal(f.allowed('request.review'),true);assert.equal(f.allowed('pbb.id'),false);
 assert.equal(f.access.audit('one').length,2);assert.equal(f.access.audit('one')[0].actor,actor.email);
});
test('a demotion drops personal grants but keeps blocks and the new title’s defaults',t=>{
 const f=fixture(t,'Supervisor');f.grant([...rules,{feature:'report.dashboard',effect:'allow'}]);f.change({position:'Agent'});
 assert.equal(f.access.state('one').needsReview,false);
 assert.equal(f.allowed('pbb.access'),true);assert.equal(f.allowed('pbb.dashboard'),false);assert.equal(f.allowed('report.dashboard'),false);assert.equal(f.allowed('admin.access'),false);
 assert.deepEqual(f.access.read('one').rules.map(rule=>rule.effect),['deny']);
});
test('a title change combined with an account move still suspends access until reviewed',t=>{
 const f=fixture(t,'Lead');f.grant(rules);f.change({position:'Supervisor',...other});
 assert.equal(f.access.state('one').needsReview,true);assert.equal(f.allowed('pbb.access'),false);assert.equal(f.access.read('one').revision,1);
});
test('a title change never reactivates access that was already suspended',t=>{
 const f=fixture(t,'Lead');f.grant(rules);f.change({...other});f.change({position:'Supervisor'});
 assert.equal(f.access.state('one').needsReview,true);assert.equal(f.allowed('pbb.access'),false);
});
test('ordinary profile edits leave personal settings untouched',t=>{
 const f=fixture(t,'Lead');f.grant(rules);f.change({phone:'3105550100'});assert.equal(f.access.read('one').revision,1);assert.equal(f.allowed('pbb.dashboard'),true);
});
