import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import * as webpush from 'web-push';
import express from 'express';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url),{createWebPushTransport,validateSubscription}=require('../migration-runtime/has/server/webPushTransport');
const ecdh=crypto.createECDH('prime256v1');ecdh.generateKeys();
const subscription={endpoint:'https://web.push.apple.com/fixture',keys:{p256dh:ecdh.getPublicKey().toString('base64url'),auth:crypto.randomBytes(16).toString('base64url')}};
test('device registration persists only for signed-in linked employees and disabling is scoped to its owner',async()=>{
 const {registerPush}=require('../migration-runtime/has/server/approvalPush'),db=new Database(':memory:'),app=express();app.use(express.json());
 const service=registerPush(app,{employees:{db},profiles:{linked:u=>u.uid!=='unlinked'},authenticate:async req=>{const uid=req.get('Authorization');if(!uid)throw Error('Sign in required');return {uid};},env:{}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
 const deviceId='11111111-1111-4111-8111-111111111111',body={deviceId,subscription,platform:'ios-pwa'};
 const post=(uid,value)=>fetch(base+'/notification-api/device',{method:'POST',headers:{'Content-Type':'application/json',...(uid?{Authorization:uid}:{}),'User-Agent':'iPhone'},body:JSON.stringify(value)});
 try{
  assert.equal((await post(null,body)).status,401);assert.equal((await post('unlinked',body)).status,403);
  assert.equal((await post('employee',body)).status,200);let row=db.prepare('SELECT * FROM notification_tokens').get();assert.equal(row.uid,'employee');assert.equal(row.enabled,1);assert(row.token.startsWith('webpush:'));
  await post('other',{deviceId,enabled:false});assert.equal(db.prepare('SELECT enabled FROM notification_tokens').get().enabled,1);
  await post('employee',{deviceId,enabled:false});assert.equal(db.prepare('SELECT enabled FROM notification_tokens').get().enabled,0);
  assert.equal((await post('employee',{...body,subscription:{...subscription,endpoint:'https://127.0.0.1/private'}})).status,400);
 }finally{service.close();await new Promise(r=>server.close(r));db.close();}
});
test('delivery keeps responsibility checks, employee policies and idempotency',async()=>{
 const {createPushService}=require('../migration-runtime/has/server/approvalPush'),db=new Database(':memory:');let sent=0;
 const service=createPushService({db,env:{},send:async()=>sent++});
 db.prepare('INSERT INTO notification_tokens VALUES(?,?,?,?,?,?,?,?,1)').run('token','employee','device','registered-token','ios-pwa','iPhone','now','now');
 service.resolvers.set('uniform',()=>({stage:'review'}));service.enqueue('uniform','current','review','employee',{title:'Approval Required'});await service.flush();await service.flush();assert.equal(sent,1);
 service.enqueue('uniform','obsolete','old-stage','employee',{});await service.flush();assert.equal(sent,1);
 service.filters.set('policy',()=>false);service.enqueue('uniform','disallowed','review','employee',{});await service.flush();assert.equal(sent,1);
 service.close();db.close();
});
test('subscriptions accept browser push endpoints and reject arbitrary URLs and malformed keys',()=>{
 assert.equal(validateSubscription(subscription).endpoint,subscription.endpoint);
 for(const endpoint of ['https://127.0.0.1/private','http://fcm.googleapis.com/x','https://push.apple.com.evil.example/x','https://user:secret@fcm.googleapis.com/x','https://fcm.googleapis.com:8443/x'])assert.throws(()=>validateSubscription({...subscription,endpoint}));
 assert.throws(()=>validateSubscription({...subscription,keys:{...subscription.keys,auth:'bad'}}));
});
test('encrypted delivery uses the configured key pair without exposing it to clients',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'has-webpush-')),filename=path.join(dir,'keys.json'),keys=webpush.generateVAPIDKeys();
 fs.writeFileSync(filename,JSON.stringify(keys));let sent;
 try{const transport=createWebPushTransport({env:{HAS_WEB_PUSH_KEY_PATH:filename,PUBLIC_ORIGIN:'https://has-station.com'},sendNotification:async(...args)=>{sent=args;}});assert(transport.configured());assert.equal(transport.publicKey,keys.publicKey);await transport.send('webpush:'+JSON.stringify(subscription),{title:'Approval Required',body:'Review your request.'});assert.equal(sent[0].endpoint,subscription.endpoint);assert.equal(JSON.parse(sent[1]).title,'Approval Required');assert.equal(sent[2].vapidDetails.privateKey,keys.privateKey);const request=webpush.generateRequestDetails(sent[0],sent[1],sent[2]);assert.equal(request.headers['Content-Encoding'],'aes128gcm');assert(request.body.length>sent[1].length);}finally{fs.rmSync(dir,{recursive:true});}
});
test('worker displays one tagged notification and opens only HAS Station',async()=>{
 const handlers={},shown=[];let opened;const self={location:{origin:'https://has-station.com'},addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async(...args)=>shown.push(args)},clients:{matchAll:async()=>[],openWindow:async url=>opened=url}};
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/has-notifications-sw.js','utf8'),{self,URL});
 let pending;handlers.push({data:{json:()=>({type:'approval_required',source:'uniform',requestId:'request',approvalStage:'review',title:'Approval Required',body:'Review request',url:'https://evil.example'})},waitUntil:p=>pending=p});await pending;
 assert.equal(shown.length,1);assert.equal(shown[0][1].data.url,'/home');assert.equal(shown[0][1].tag,'approval_required:uniform:request:review');
 handlers.notificationclick({notification:{close(){},data:shown[0][1].data},waitUntil:p=>pending=p});await pending;assert.equal(opened,'https://has-station.com/home');
 handlers.notificationclick({notification:{close(){},data:{url:'https://evil.example'}},waitUntil:()=>assert.fail('External notification URL must be rejected')});
});
