const test=require('node:test');
const assert=require('node:assert/strict');
const Database=require('better-sqlite3');
const {createWelcomeFailure}=require('../migration-runtime/has/server/accountWelcomeFailure');
const {sender}=require('../migration-runtime/has/server/hasPbbGmail');

test('bounce scan does not download the same bounce twice', async()=>{
 const db=new Database(':memory:');
 db.exec("CREATE TABLE account_welcome_mail(operation_id TEXT,email TEXT,payload TEXT,sent_at TEXT,message_id TEXT,status TEXT); CREATE TABLE pbb_employees(singleton INTEGER,data TEXT)");
 db.prepare("INSERT INTO pbb_employees VALUES(1,?)").run(JSON.stringify({employees:[]}));
 let at=0,gets=0;
 const bounce=id=>({id,payload:{headers:[{name:'From',value:'Mail Delivery Subsystem <mailer-daemon@googlemail.com>'}],parts:[{body:{data:Buffer.from('Status: 5.1.1\n<has-welcome-op'+id+'@has-station.com>').toString('base64url')}}]}});
 const gmail={users:{messages:{
  list:async()=>({data:{messages:[{id:'b1'},{id:'b2'},{id:'n1'}]}}),
  get:async({id})=>{gets++;return {data:id==='n1'?{id,payload:{headers:[{name:'From',value:'someone@example.com'}]}}:bounce(id)};}
 }}};
 const failure=createWelcomeFailure({db,open:()=>({}),now:()=>at,getClient:()=>({gmail,userId:'me',sender})});
 await failure.tick();assert.equal(gets,3);
 at+=300001;await failure.tick();assert.equal(gets,3,'matched bounces and non-bounces are remembered');
});
