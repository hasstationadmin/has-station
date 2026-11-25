const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const req=createRequire('/var/www/has-station/migration-runtime/has/server/accountWelcome.js');
const {report,createWelcomeFailure}=require('../migration-runtime/has/server/accountWelcomeFailure');
const Database=req('better-sqlite3');
const payload=text=>({headers:[{name:'From',value:'Mail Delivery <mailer-daemon@googlemail.com>'}],body:{data:Buffer.from(text).toString('base64url')}});
const dsn={payload:payload('Original-Message-ID: <has-welcome-op1@has-station.com>\nFinal-Recipient: rfc822; employee@example.com\nAction: delayed\nStatus: 4.2.2\nDiagnostic-Code: smtp; 452 4.2.2 Inbox out of storage')};
assert.equal(report(dsn).kind,'delayed');assert.equal(report({payload:payload('unrelated 4.2.2')}),null);
assert.equal(report({payload:{...dsn.payload,headers:[{name:'From',value:'other@example.com'}]}}),null);
assert.equal(report({payload:payload('Message-ID: <has-welcome-op1@has-station.com>\nStatus: 5.1.1\nDiagnostic-Code: smtp; unknown recipient')}).kind,'failed');
(async()=>{
 const db=new Database(':memory:');
 db.exec('CREATE TABLE account_welcome_mail(operation_id TEXT,email TEXT,payload TEXT,sent_at TEXT,message_id TEXT);CREATE TABLE pbb_employees(singleton INTEGER,data TEXT)');
 db.prepare('INSERT INTO account_welcome_mail VALUES(?,?,?,?,NULL)').run('op1','employee@example.com',JSON.stringify({name:'Employee',station:'LAX',account:'VS',password:'SECRET'}),'2026-11-25');
 db.prepare('INSERT INTO pbb_employees VALUES(1,?)').run(JSON.stringify({employees:[{position:'Business Manager',station:'LAX',account:'VS',companyEmail:'bm@example.com'},{position:'Business Manager',station:'LAX',account:'MU',companyEmail:'wrong@example.com'},{position:'Business Manager',station:'LAX',account:'VS',companyEmail:'disabled@example.com',accountDisabled:true}]}));
 const sent=[];let fail=true;
 const gmail={users:{messages:{list:async p=>({data:p.q.startsWith('in:sent')?{}:{messages:[{id:'bounce'}]}}),get:async()=>({data:dsn}),send:async p=>{if(fail)throw Error('temporary');sent.push(Buffer.from(p.requestBody.raw,'base64url').toString());return {data:{id:'notice'}};}}}};
 const worker=createWelcomeFailure({db,open:JSON.parse,getClient:()=>({gmail,userId:'me',sender:'sender@example.com'})});
 await assert.rejects(worker.tick());assert.equal(db.prepare('SELECT count(*) n FROM account_welcome_failure_notice').get().n,0);
 fail=false;await worker.tick();await worker.tick();assert.equal(sent.length,1);assert.match(sent[0],/To: bm@example.com/);assert.doesNotMatch(sent[0],/wrong@example.com|disabled@example.com/);
 const encoded=sent[0].match(/Content-Type: text\/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([^\r\n]+)/)[1];const body=Buffer.from(encoded,'base64').toString();const html=Buffer.from(sent[0].match(/Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([^\r\n]+)/)[1],'base64').toString();assert.match(html,/OPERATIONS PLATFORM/);assert.match(html,/Welcome email delayed/);assert.match(html,/bm@example.com|Employee/);assert.doesNotMatch(html,/SECRET|Error:|Inbox out of storage/);assert.doesNotMatch(body,/Error:|Inbox out of storage/);assert.doesNotMatch(sent[0].split("\r\n").find(x=>x.startsWith("Subject:")),/WELCOME-ERR|[a-f0-9]{64}/);assert.doesNotMatch(body,/SECRET/);
 const rewritten=report({payload:payload('Message-ID: <rewritten@mail.gmail.com>\nStatus: 4.2.2')});assert.deepEqual(rewritten.originalIds,['<rewritten@mail.gmail.com>']);
 worker.record('op1','failed','5.1.1 unknown recipient');await worker.tick();assert.equal(sent.length,2);
 worker.record('op1','send-error','Service unavailable');await worker.tick();assert.equal(sent.length,3);
 console.log('PASS: delayed/permanent DSN parsing, unrelated mail rejection, exact BM scope, disabled exclusion, notice retries, deduplication, no credentials, direct send errors');
})().catch(e=>{console.error(e);process.exitCode=1;});

