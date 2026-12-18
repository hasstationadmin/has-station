const test=require('node:test');
const assert=require('node:assert/strict');
const Database=require('better-sqlite3');
const {createLimiter,throttled}=require('../migration-runtime/has/server/hasPbbGmail');
const {createImporter,dayFilled}=require('../migration-runtime/has/server/hasMuEmail');

function clock(start=0){
 let at=start;const log=[];
 return {now:()=>at,sleep:async ms=>{log.push(ms);at+=ms;},advance:ms=>{at+=ms;},log};
}

test('Gmail limiter spreads quota units over time instead of bursting', async()=>{
 const c=clock(),limit=createLimiter({unitsPerMinute:600,burstSeconds:10,now:c.now,sleep:c.sleep,log:()=>{}});
 // capacity = 100 units; 30 gets (5 units each) = 150 units -> the last 50 units wait 5 seconds at 10 units/s.
 for(let i=0;i<30;i++)await limit.run('users.messages.get','test',async()=>'ok');
 assert.equal(c.now(),5000);
 // A send costs 100 units, so it waits for a full bucket.
 await limit.run('users.messages.send','test',async()=>'sent');
 assert.equal(c.now(),15000);
});

test('a request rejected for rate or quota is retried; other errors are not', async()=>{
 const c=clock(),limit=createLimiter({unitsPerMinute:60000,now:c.now,sleep:c.sleep,log:()=>{}});
 let calls=0;
 const result=await limit.run('users.messages.send','test',async()=>{calls++;if(calls<3)throw Object.assign(Error("Quota exceeded for quota metric 'Total Query Cost'"),{code:429});return 'sent';});
 assert.equal(result,'sent');assert.equal(calls,3);assert.ok(c.now()>=15000);
 let other=0;
 await assert.rejects(limit.run('users.messages.get','test',async()=>{other++;throw Object.assign(Error('Not Found'),{code:404});}),/Not Found/);
 assert.equal(other,1);
 let forbidden=0;
 await assert.rejects(limit.run('users.messages.get','test',async()=>{forbidden++;throw Object.assign(Error('Insufficient Permission'),{code:403,errors:[{reason:'insufficientPermissions'}]});}),/Insufficient/);
 assert.equal(forbidden,1);
});

test('the throttled client keeps the Gmail method receiver and reports usage by job', async()=>{
 const c=clock(),lines=[];
 const limit=createLimiter({unitsPerMinute:60,burstSeconds:120,now:c.now,sleep:c.sleep,log:(...a)=>lines.push(a.join(' '))});
 const messages={context:{x:1},seen:null,async get(params){this.seen=params;return {data:{id:params.id}};}};
 const users=throttled({messages,getProfile:async()=>({data:{emailAddress:'a@b.c'}})},'users',limit);
 assert.deepEqual((await users.messages.get({id:'m1'})).data,{id:'m1'});
 assert.deepEqual(messages.seen,{id:'m1'});
 // 5 gets = 25 units, above a third of the 60-unit limit, so the minute is logged.
 for(let i=2;i<=5;i++)await users.messages.get({id:'m'+i});
 assert.equal(lines.length,0,'nothing is logged mid-minute');
 c.advance(61000);await users.getProfile();
 assert.equal(lines.length,1);assert.match(lines[0],/Gmail quota usage/);assert.match(lines[0],/gmail-quota-and-mu-rest\.test\.cjs/);
});

const scope={station:'LAX',account:'MU'};
const pairs=[{station:'LAX',account:'MU',inbound:{flightNo:'MU583',days:[1,2,3,4,5,6,7]},outbound:{flightNo:'MU586',days:[1,2,3,4,5,6,7]}}];
const model={days:[{day:9,start:10,end:13}],cells:{}};
function report(values){return {read:()=>({values,extraRows:{}}),template:async()=>model};}

test('today is filled only when every configured flight has its actual time', async()=>{
 const date='2026-12-09',check=values=>dayFilled({...report(values),schedule:()=>pairs,scope,date});
 assert.equal(await check({C10:'MU583',F10:'10:02',C11:'MU586',G11:'12:30'}),false,'departure not yet off block');
 assert.equal(await check({C10:'MU583',C11:'MU586',G11:'12:30',H11:'12:41'}),false,'arrival missing');
 assert.equal(await check({C10:'MU583',F10:'10:02',C11:'MU586',G11:'12:30',H11:'12:41'}),true);
 assert.equal(await check({C10:'MU583',F10:'10:02',C11:'MU586',G11:'12:30',H11:'12:41',C12:'MU5106',G12:'18:00'}),false,'an extra flight with an STD must depart too');
 assert.equal(await dayFilled({...report({}),schedule:()=>[],scope,date}),false,'no configured flight keeps importing');
});

test('MU import stops searching Gmail one hour after today is filled, and resumes the next day', async()=>{
 const db=new Database(':memory:');
 const day=Date.parse('2026-12-09T20:00:00Z');let at=day,values={C10:'MU583',F10:'10:02',C11:'MU586',G11:'12:30',H11:'12:41'},calls=0;
 const gmail={users:{getProfile:async()=>{calls++;return {data:{emailAddress:require('../migration-runtime/has/server/hasPbbGmail').sender}};},messages:{list:async()=>{calls++;return {data:{messages:[]}};},get:async()=>{calls++;throw Error('unexpected');}}}};
 const importer=createImporter({database:()=>db,read:()=>({values,extraRows:{}}),key:()=>'LAX/MU',template:async()=>model,live:{publish(){}},schedule:()=>pairs,getClient:()=>({gmail,userId:'me'}),now:()=>at,log:()=>{},restWhenFilled:true});
 await importer.tick();assert.equal(calls,2,'first scan runs');
 at+=30*60000;await importer.tick();assert.equal(calls,4,'still searching within the hour');
 at+=31*60000;await importer.tick();assert.equal(calls,4,'resting after one hour');assert.equal(importer.resting(),true);
 values={...values,H11:''};at+=10*60000;await importer.tick();assert.equal(calls,6,'a cleared actual time resumes the search');
 values={...values,H11:'12:41'};at=Date.parse('2026-12-10T20:00:00Z');await importer.tick();assert.equal(calls,8,'a new day searches again');
});
