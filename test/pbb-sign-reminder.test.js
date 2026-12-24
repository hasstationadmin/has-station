import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url),S='../migration-runtime/has/server/';
const {createSignReminder}=require(S+'pbbSignReminder.js');
// EK1 arrives at 12:00 in Los Angeles every day.
const AT=minutes=>new Date(Date.parse('2026-12-23T20:00:00Z')+minutes*60000);
function setup(record,rules=[]){
 const db=new Database(':memory:'),staff=new Database(':memory:');
 db.exec('CREATE TABLE has_pbb_records(id TEXT PRIMARY KEY,station TEXT,account TEXT,date TEXT,data TEXT)');
 staff.exec('CREATE TABLE employee_accounts(uid TEXT,employee_id TEXT)');
 const roster=[['dan','Agent','EK'],['sue','Supervisor','EK'],['bob','Business Manager','EK'],['oli','Supervisor','OPS'],['kim','Business Manager','KE'],['max','Supervisor','MU']].map(([id,position,account])=>({id,position,account,station:'LAX',name:id}));
 for(const e of roster)staff.prepare('INSERT INTO employee_accounts VALUES(?,?)').run('u-'+e.id,e.id);
 const put=r=>db.prepare('INSERT OR REPLACE INTO has_pbb_records VALUES(?,?,?,?,?)').run(r.id,r.station,r.account,r.date,JSON.stringify(r));
 const base={id:'r1',station:'LAX',account:'EK',date:'2026-12-23',flightNo:'EK1',gate:'152',bridge:'L1',type:'arrival',movement:'arrival',createdAt:AT(-30).toISOString(),updatedAt:AT(5).toISOString(),owners:{},signatures:{}};
 const r={...base,...record};put(r);
 const flightOff=require(S+'pbbFlightOff.js').create({db}),flightExtra=require(S+'pbbFlightExtra.js').create({db}),opsDuty=require(S+'pbbOpsDuty.js').create({db});
 if(rules.length)opsDuty.save({revision:0,rules},{known:new Set(['EK']),by:'t',at:'t'});
 const jobs=new Map(),push={resolvers:new Map(),enqueue(source,id,stage,uid,payload){const key=id+uid;if(!jobs.has(key))jobs.set(key,{id,stage,uid,payload});}};
 const none={flightNo:'',days:[]},pairs=['EK','KE'].map(account=>({station:'LAX',account,inbound:{flightNo:account+'1',days:[1,2,3,4,5,6,7],standardTime:'12:00',daylightTime:'12:00'},outbound:none}));
 let clock=AT(0);const reminder=createSignReminder({db,employees:{db:staff,get:()=>({employees:roster})},schedule:()=>({pairs}),flightOff,flightExtra,opsDuty,push,now:()=>clock,intervalMs:0});
 return {r,put,flightOff,jobs,resolve:job=>push.resolvers.get('pbb_sign')(job.uid,job.id),at(minutes){clock=AT(minutes);reminder.tick();return [...jobs.values()].map(j=>j.uid+' '+j.stage);}};
}
const sign=(id,extra={})=>({employeeId:id,at:AT(5).toISOString(),...extra});

test('the person who opened a role is reminded after 30 minutes and once more after 2 hours',()=>{
 const t=setup({owners:{driver:'dan'}});
 assert.deepEqual(t.at(29),[]);
 assert.deepEqual(t.at(30),['u-dan first']);assert.deepEqual(t.at(90),['u-dan first']);
 assert.deepEqual(t.at(120),['u-dan first','u-dan second']);assert.equal(t.at(300).length,2);
 assert.equal([...t.jobs.values()][0].payload.url,'/has-pbb.html');
});
test('someone still working on the checklist is not interrupted, and old flights stay quiet',()=>{
 const busy=setup({owners:{driver:'dan'},updatedAt:AT(25).toISOString()});assert.deepEqual(busy.at(35),[]);assert.deepEqual(busy.at(41),['u-dan first']);
 assert.deepEqual(setup({owners:{driver:'dan'}}).at(361),[]);
});
test('a half nobody opened goes to the Supervisors of that account after 1 hour',()=>{
 const t=setup({owners:{driver:'dan'},signatures:{driver:sign('dan')}});
 assert.deepEqual(t.at(59),[]);assert.deepEqual(t.at(60),['u-sue missing']);assert.match([...t.jobs.values()][0].payload.body,/No Spotter has signed/);
 const noSupervisor=setup({account:'KE',flightNo:'KE1',signatures:{driver:sign('dan')},owners:{driver:'dan'}});assert.deepEqual(noSupervisor.at(60),['u-kim missing']);
});
test('a half that LAX/OPS does goes to the OPS Supervisor',()=>{
 const t=setup({owners:{driver:'dan'},signatures:{driver:sign('dan')}},[{account:'EK',type:'arrival',role:'spotter',flights:null}]);
 assert.deepEqual(t.at(60),['u-oli missing']);
});
test('nothing is sent for a cancelled flight, an automatic signature or a flight finished on another bridge',()=>{
 const off=setup({owners:{driver:'dan'}});off.flightOff.set({station:'LAX',account:'EK',date:'2026-12-23',type:'arrival',flightNo:'EK1',reason:'cancelled',by:'t',at:'t'});assert.deepEqual(off.at(60),[]);
 assert.deepEqual(setup({owners:{spotter:'has-ops-ramp'},signatures:{spotter:sign('has-ops-ramp',{source:'configured-ops-arrival'})}}).at(60),[]);
 const other=setup({owners:{driver:'dan'},signatures:{driver:sign('dan')}});other.put({...other.r,id:'r2',bridge:'L2',completedAt:AT(10).toISOString()});assert.deepEqual(other.at(60),[]);
});
test('a message waiting to be sent is dropped once the role is signed or taken over',()=>{
 const t=setup({owners:{driver:'dan'}});t.at(30);const job=[...t.jobs.values()][0];
 assert.deepEqual(t.resolve(job),{stage:'first'});
 t.put({...t.r,owners:{driver:'max'}});assert.equal(t.resolve(job),null);
 t.put({...t.r,signatures:{driver:sign('dan')}});assert.equal(t.resolve(job),null);
});
