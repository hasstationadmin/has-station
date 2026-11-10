import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import express from 'express';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url),feedback=require('../migration-runtime/has/server/siteFeedback');
const payload=()=>({id:crypto.randomUUID(),type:'issue',title:'Feedback fixture',details:'The account picker needs a clearer label.',page:'/has-report?token=not-retained',attachments:[]});

test('feedback sends only to Lake through the configured Gmail account with attachments and duplicate reconciliation',async()=>{
 const data={...payload(),at:'2026-11-10T01:00:00Z',author:{name:'Test Employee',email:'employee@example.test',station:'LAX',account:'SQ'},attachments:[{name:'screenshot.png',type:'image/png',data:Buffer.from('png-fixture').toString('base64')}]};
 let calls=0,raw;
 const gmail={users:{getProfile:async()=>({data:{emailAddress:'hasstationadmin@gmail.com'}}),messages:{list:async()=>({data:{messages:[]}}),send:async args=>{calls++;raw=Buffer.from(args.requestBody.raw,'base64url').toString();return {data:{id:'gmail-ack'}};}}}};
 assert.equal(await feedback.createSender(()=>({gmail,userId:'me'}))(data),'gmail-ack');assert.equal(calls,1);assert(raw.includes('To: lake.xia@hallmark-aviation.com'));assert(raw.includes('From: HAS Station <hasstationadmin@gmail.com>'));assert(raw.includes('filename="screenshot.png"'));assert(raw.includes(Buffer.from('png-fixture').toString('base64')));
 gmail.users.messages.list=async()=>({data:{messages:[{id:'existing'}]}});gmail.users.messages.get=async()=>({data:{payload:{headers:[{name:'Subject',value:`[HAS Feedback ${data.id}] ${data.title}`},{name:'To',value:feedback.recipient}]}}});assert.equal(await feedback.createSender(()=>({gmail,userId:'me'}))(data),'existing');assert.equal(calls,1);
});

test('saved feedback is idempotent, owned by its submitter, retried after mail failures and validated before sending',async()=>{
 const db=new Database(':memory:');let time=new Date('2026-11-10T01:00:00Z'),attempt=0;
 const store=feedback.createFeedbackStore({db,now:()=>time,send:async()=>{if(++attempt===1)throw Error('temporary');return 'gmail-ack';}}),user={uid:'employee',email:'employee@example.test'},employee={name:'Employee',station:'LAX',account:'SQ'},body=payload();
 try{store.save(user,employee,body);await store.flush();assert.equal(store.status(user,body.id).status,'pending');store.save(user,employee,body);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM site_feedback').get().n,1);assert.throws(()=>store.status({uid:'other'},body.id),e=>e.status===404);assert.throws(()=>store.save(user,employee,{...body,details:'changed'}),e=>e.status===409);time=new Date(+time+31000);await store.flush();assert.equal(store.status(user,body.id).status,'sent');await store.flush();assert.equal(attempt,2);assert.equal(JSON.parse(db.prepare('SELECT data FROM site_feedback').get().data).page,'/has-report');assert.throws(()=>feedback.validate({...payload(),title:'bad\r\nheader'}));assert.throws(()=>feedback.validate({...payload(),attachments:[{name:'bad.png',type:'image/png',data:'YmFk'}]}));}finally{store.close();db.close();}
});

test('feedback API requires linked sign-in and acknowledges actual Gmail delivery',async()=>{
 const db=new Database(':memory:'),app=express();app.use(express.json());let sent;
 const store=feedback.registerSiteFeedback(app,{employees:{db},profiles:{linked:user=>user.uid==='employee'?{name:'Employee',station:'LAX',account:'SQ'}:null},authenticate:async req=>{if(!req.get('Authorization'))throw Error('signed out');return {uid:req.get('Authorization'),email:'employee@example.test'};},send:async data=>{sent=data;return 'gmail-ack';}});
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));const base='http://127.0.0.1:'+server.address().port+'/feedback-api';
 const post=(uid,body)=>fetch(base,{method:'POST',headers:{'Content-Type':'application/json',...(uid?{Authorization:uid}:{})},body:JSON.stringify(body)});
 try{assert.equal((await post(null,payload())).status,401);assert.equal((await post('unlinked',payload())).status,403);const body=payload(),response=await post('employee',body);assert.equal(response.status,200);assert.equal((await response.json()).status,'sent');assert.equal(sent.author.name,'Employee');assert.equal((await fetch(base+'/'+body.id,{headers:{Authorization:'other'}})).status,403);}finally{store.close();await new Promise(resolve=>server.close(resolve));db.close();}
});

test('floating Feedback opens its form and displays confirmation after a successful authenticated submission',async()=>{
 const {document,window:dom}=parseHTML('<html><body></body></html>');dom.HTMLElement.prototype.showModal=function(){this.open=true;};dom.HTMLElement.prototype.close=function(){this.open=false;};dom.HTMLFormElement=class{};
 let current={uid:'employee',getIdToken:async()=> 'signed-in'},callback,submitted;
 const window={firebase:{apps:[{}]}},auth={currentUser:current,onAuthStateChanged:fn=>callback=fn};
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/site-feedback.js','utf8'),{window,document,firebase:{auth:()=>auth},crypto,AbortSignal,location:{pathname:'/home'},fetch:async(_path,options)=>{submitted=JSON.parse(options.body);return {ok:true,json:async()=>({status:'sent'})};}});
 const form=document.querySelector('form');form.reset=()=>{};const file=document.querySelector('#feedback-attachments');file.files=[];
 document.querySelector('.site-feedback-button').click();assert(document.querySelector('dialog').open);document.querySelector('#feedback-subject').value='Fixture title';document.querySelector('#feedback-details').value='Fixture description';await form.onsubmit({preventDefault(){}});assert.equal(submitted.type,'issue');assert.equal(submitted.page,'/home');assert.equal(document.querySelector('[data-feedback-success]').hidden,false);callback(null);assert(document.querySelector('.site-feedback-button').hidden);
});

test('shipped website interface source contains no Chinese UI text',()=>{
 const root='migration-runtime/has/public';
 const walk=directory=>fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(directory+'/'+entry.name):/\.(?:js|css|html)$/.test(entry.name)?[directory+'/'+entry.name]:[]);
 for(const file of walk(root))assert(!/[\u3400-\u9fff]/.test(fs.readFileSync(file,'utf8')),file);
});
