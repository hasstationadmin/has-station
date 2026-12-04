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

test('codes are checked by email, tolerate spacing and case, lock after repeated misses and expire',()=>{
 codes.use(new Database(':memory:'));
 const code=codes.issue('worker@hallmark-aviation.com',1000);assert.match(code,/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
 assert.equal(codes.check('WORKER@hallmark-aviation.com',' '+code.toLowerCase().replace('-',' ')+' ',2000),true);
 assert.equal(codes.check('other@hallmark-aviation.com',code,2000),false);
 assert.equal(codes.check('worker@hallmark-aviation.com',code,1000+15*86400000),false);
 for(let i=0;i<8;i++)assert.equal(codes.check('worker@hallmark-aviation.com','AAAA-AAAA',2000),false);
 assert.equal(codes.check('worker@hallmark-aviation.com',code,2000),false);
 const replaced=codes.issue('worker@hallmark-aviation.com',3000);assert.equal(codes.check('worker@hallmark-aviation.com',replaced,4000),true);
});

test('hallmark welcome email has the code and no links; other domains keep the button',()=>{
 const coded=renderAccountWelcome({name:'Pat',to:'pat@hallmark-aviation.com',station:'JFK',account:'VS',setupCode:'ABCD-EFGH',passwordSetupLink:'https://x.test/pw',verificationEntryLink:'https://has-station.com/verify-email.html#v'});
 assert.match(coded.html,/ABCD-EFGH/);assert.match(coded.text,/Setup code: ABCD-EFGH/);assert.match(coded.text,/has-station\.com\/setup/);
 assert.doesNotMatch(coded.html,/<a\s/i);assert.doesNotMatch(coded.html+coded.text,/https?:\/\//);assert.doesNotMatch(coded.html,/__SETUP_CODE__/);
 const normal=renderAccountWelcome({name:'Pat',to:'pat@gmail.com',station:'JFK',account:'VS',passwordSetupLink:'https://x.test/pw',verificationEntryLink:'https://has-station.com/verify-email.html#v'});
 assert.match(normal.html,/Verify email &amp; set password/);assert.doesNotMatch(normal.text,/Setup code/);
});

test('setup page endpoint verifies the email and returns a password setup address',async t=>{
 codes.use(new Database(':memory:'));const code=codes.issue('pat@hallmark-aviation.com');
 const user={uid:'u1',email:'pat@hallmark-aviation.com',emailVerified:false,disabled:false,metadata:{}},updates=[];
 const firebase={getUserByEmail:async email=>{if(email!==user.email)throw Error('missing');return user;},updateUser:async(uid,data)=>{updates.push([uid,data]);Object.assign(user,data);},generatePasswordResetLink:async()=>'https://has-station.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=fresh'};
 const app=express();app.use(express.json());registerSetupCode(app,{firebase,codes,rateLimit:()=>(req,res,next)=>next(),origin:'https://has-station.com'});
 const server=app.listen(0);t.after(()=>server.close());
 const post=body=>fetch('http://127.0.0.1:'+server.address().port+'/login-support-api/setup-code',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://has-station.com'},body:JSON.stringify(body)});
 assert.equal((await post({email:user.email,code:'ZZZZ-ZZZZ'})).status,400);assert.equal(updates.length,0);
 const ok=await post({email:'PAT@hallmark-aviation.com',code});assert.equal(ok.status,200);
 assert.equal((await ok.json()).passwordSetupUrl,'https://has-station.com/reset-password.html#oobCode=fresh');
 assert.deepEqual(updates,[['u1',{emailVerified:true}]]);
 user.metadata.lastSignInTime='now';assert.deepEqual(await (await post({email:user.email,code})).json(),{signIn:true});
 user.disabled=true;assert.equal((await post({email:user.email,code})).status,409);
});
