import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import express from 'express';
import Database from 'better-sqlite3';
import {registerSetupCode} from '../server/setup-code-flow.js';
const require=createRequire(import.meta.url);
const codes=require('../migration-runtime/has/server/accountSetupCode.js');
const {renderAccountWelcome}=require('../migration-runtime/has/server/accountWelcome.js');

test('only hallmark-aviation.com addresses use setup codes',()=>{
 assert.equal(codes.usesSetupCode('Someone@Hallmark-Aviation.com'),true);
 for(const email of ['a@gmail.com','a@hallmark-aviation.com.evil.test','a@sub.hallmark-aviation.com',''])assert.equal(codes.usesSetupCode(email),false,email);
});

test('a code alone finds its account, tolerates spacing and case, is replaced by a new code and expires',()=>{
 codes.use(new Database(':memory:'));
 const code=codes.issue('Worker@hallmark-aviation.com',1000);assert.match(code,/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
 assert.equal(codes.find(' '+code.toLowerCase().replace('-',' ')+' ',2000),'worker@hallmark-aviation.com');
 assert.equal(codes.find('AAAA-AAAA',2000),null);assert.equal(codes.find('ABC',2000),null);
 assert.equal(codes.find(code,1000+15*86400000),null);
 const replaced=codes.issue('worker@hallmark-aviation.com',3000);
 if(replaced!==code)assert.equal(codes.find(code,4000),null);
 assert.equal(codes.find(replaced,4000),'worker@hallmark-aviation.com');
 const other=codes.issue('other@hallmark-aviation.com',3000);assert.equal(codes.find(other,4000),'other@hallmark-aviation.com');
});

test('hallmark welcome email has the code, three steps and no links; other domains keep the button',()=>{
 const coded=renderAccountWelcome({name:'Pat',to:'pat@hallmark-aviation.com',station:'JFK',account:'VS',setupCode:'ABCD-EFGH',passwordSetupLink:'https://x.test/pw',verificationEntryLink:'https://has-station.com/verify-email.html#v'});
 assert.match(coded.html,/ABCD-EFGH/);assert.match(coded.text,/Setup code: ABCD-EFGH/);assert.match(coded.text,/has-station\.com\/setup/);
 assert.match(coded.text,/\n3\. /);assert.doesNotMatch(coded.text,/\n4\. /);
 assert.doesNotMatch(coded.html,/<a\s/i);assert.doesNotMatch(coded.html+coded.text,/https?:\/\//);assert.doesNotMatch(coded.html,/__SETUP_CODE__/);
 const normal=renderAccountWelcome({name:'Pat',to:'pat@gmail.com',station:'JFK',account:'VS',passwordSetupLink:'https://x.test/pw',verificationEntryLink:'https://has-station.com/verify-email.html#v'});
 assert.match(normal.html,/Verify email &amp; set password/);assert.doesNotMatch(normal.text,/Setup code/);
});

test('setup page endpoint takes only the code, verifies the email and returns a password setup address',async t=>{
 codes.use(new Database(':memory:'));const code=codes.issue('pat@hallmark-aviation.com');
 const user={uid:'u1',email:'pat@hallmark-aviation.com',emailVerified:false,disabled:false,metadata:{}},updates=[];
 const firebase={getUserByEmail:async email=>{if(email!==user.email)throw Error('missing');return user;},updateUser:async(uid,data)=>{updates.push([uid,data]);Object.assign(user,data);},generatePasswordResetLink:async()=>'https://has-station.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=fresh'};
 const app=express();app.use(express.json());registerSetupCode(app,{firebase,codes,rateLimit:()=>(req,res,next)=>next(),origin:'https://has-station.com'});
 const server=app.listen(0);t.after(()=>server.close());
 const post=(body,origin='https://has-station.com')=>fetch('http://127.0.0.1:'+server.address().port+'/login-support-api/setup-code',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
 assert.equal((await post({code})).status===200,true);updates.length=0;user.emailVerified=false;
 assert.equal((await post({code:'ZZZZ-ZZZZ'})).status,400);assert.equal(updates.length,0);
 assert.equal((await post({code},'https://evil.test')).status,403);
 const ok=await post({code:code.toLowerCase()});assert.equal(ok.status,200);
 assert.equal((await ok.json()).passwordSetupUrl,'https://has-station.com/reset-password.html#oobCode=fresh');
 assert.deepEqual(updates,[['u1',{emailVerified:true}]]);
 user.metadata.lastSignInTime='now';assert.deepEqual(await (await post({code})).json(),{signIn:true});
 user.disabled=true;assert.equal((await post({code})).status,409);
});
