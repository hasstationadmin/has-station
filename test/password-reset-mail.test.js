import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import rateLimit from 'express-rate-limit';
import {registerPasswordReset,createPasswordResetMailer} from '../server/password-reset-mail.js';

async function fixture(t,send,now=Date.now){
 const app=express();app.use(express.json());registerPasswordReset(app,{send,rateLimit,now});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 return async(email='employee@example.test')=>{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/auth-api/password-reset',{method:'POST',headers:{Origin:'https://has-station.com','Content-Type':'application/json'},body:JSON.stringify({email})});
  return {status:response.status,body:await response.json()};
 };
}

test('failed password email reports failure and permits an immediate successful retry',async t=>{
 let sends=0,offline=true,time=Date.now();
 const call=await fixture(t,async()=>{sends++;if(offline)throw Error('Mail service unavailable');},()=>time);
 const failed=await call();assert.equal(failed.status,503);assert.equal(failed.body.sent,undefined);assert.match(failed.body.error,/try again/);
 offline=false;assert.equal((await call()).status,200);assert.equal(sends,2);
 assert.equal((await call()).status,200);assert.equal(sends,2);
 time+=61000;assert.equal((await call()).status,200);assert.equal(sends,3);
});

for(const fail of [true,false])test('concurrent password email requests share the actual '+(fail?'failure':'success'),async t=>{
 let sends=0,release;const gate=new Promise(resolve=>release=resolve);
 const call=await fixture(t,async()=>{sends++;await gate;if(fail)throw Error('Mail service unavailable');});
 const first=call(),second=call();
 await new Promise(resolve=>setTimeout(resolve,40));release();
 const responses=await Promise.all([first,second]);assert.equal(sends,1);
 for(const response of responses)assert.equal(response.status,fail?503:200);
});

test('unknown email retains a generic response and successful-request cooldown',async t=>{
 let sends=0;const call=await fixture(t,async()=>{sends++;throw Object.assign(Error('Not found'),{code:'auth/user-not-found'});});
 assert.deepEqual(await call(),{status:200,body:{sent:true}});assert.deepEqual(await call(),{status:200,body:{sent:true}});assert.equal(sends,1);
});

test('mail service must acknowledge the password email before the mailer succeeds',async()=>{
 const send=createPasswordResetMailer({firebase:{getUserByEmail:async()=>({email:'employee@example.test'}),generatePasswordResetLink:async()=> 'https://has-station.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=test-code'},getClient:()=>({userId:'me',sender:'sender@example.test',gmail:{users:{messages:{send:async()=>({data:{}})}}}})});
 await assert.rejects(send('employee@example.test'),/acknowledged/);
});
