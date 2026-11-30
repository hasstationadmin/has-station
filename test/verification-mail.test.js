import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import {parseHTML} from 'linkedom';
import {createVerificationMailer,registerVerificationResend} from '../server/verification-mail.js';

const origin='https://has-station.com';
test('verification resend continues directly to password setup and skips already verified accounts',async()=>{
 let verified=false,links=0;const messages=[];
 const firebase={getUserByEmail:async()=>({email:'employee@example.test',emailVerified:verified}),generatePasswordResetLink:async(email,settings)=>{assert.equal(email,'employee@example.test');assert.equal(settings.url,origin+'/has-login.html');return 'https://example.test/set-password';},generateEmailVerificationLink:async(email,settings)=>{assert.equal(settings.url,origin+'/verify-email.html');assert.equal(email,'employee@example.test');links++;return 'https://example.test/verification';}};
 const send=createVerificationMailer({firebase,getClient:()=>({sender:'admin@example.test',userId:'me',gmail:{users:{messages:{send:async request=>{messages.push(Buffer.from(request.requestBody.raw,'base64url').toString());return {data:{id:'mail'}};}}}}})});
 await send('employee@example.test');assert.equal(links,1);assert.equal(messages.length,1);assert.match(messages[0],/To: employee@example.test/);
 verified=true;await send('employee@example.test');assert.equal(links,1);assert.equal(messages.length,1);
});

test('verification endpoint retries failed delivery, limits repeat sends and rejects cross-site requests',async t=>{
 const app=express();app.use(express.json());let sends=0,fail=true,time=Date.now();
 registerVerificationResend(app,{origin,rateLimit,now:()=>time,send:async()=>{sends++;if(fail)throw Error('offline');}});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const call=(headers={Origin:origin})=>fetch('http://127.0.0.1:'+server.address().port+'/login-support-api/verification',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({email:'employee@example.test'})});
 assert.equal((await call({Origin:'https://other.test'})).status,403);assert.equal(sends,0);
 assert.equal((await call()).status,503);fail=false;assert.equal((await call()).status,200);assert.equal(sends,2);
 assert.equal((await call()).status,200);assert.equal(sends,2);time+=61000;assert.equal((await call()).status,200);assert.equal(sends,3);
});

async function helpFixture(issue,respond=()=>({ok:true,json:async()=>({sent:true,reference:'AR-TEST'})}),hash=''){
 const {window,document}=parseHTML(fs.readFileSync(new URL('../migration-runtime/has/public/cant-login.html',import.meta.url),'utf8')),calls=[];
 for(const form of document.querySelectorAll('form')){
   Object.defineProperty(form,'elements',{value:new Proxy({},{get:(_,name)=>form.querySelector('[name="'+String(name)+'"]')})});form.reportValidity=()=>true;
 }
 window.HTMLElement.prototype.focus=function(){};
 class Fields{constructor(form){this.fields=[...form.querySelectorAll('input,textarea')].filter(el=>el.name&&!el.disabled).map(el=>[el.name,el.value||'']);} [Symbol.iterator](){return this.fields[Symbol.iterator]();}}
 vm.runInNewContext(fs.readFileSync(new URL('../migration-runtime/has/public/cant-login.js',import.meta.url),'utf8'),{document,crypto,Event:window.Event,URLSearchParams,location:{search:'?issue='+issue,hash,pathname:'/cant-login'},history:{replaceState(){}},AbortSignal,FormData:Fields,fetch:async(url,options)=>{calls.push({url,options});return respond(url,options);}});
 return {window,document,calls};
}

test('expired link asks only for email first and exposes recreation only as a fallback',async()=>{
 const {window,document,calls}=await helpFixture('verification-expired');
 assert.equal(document.getElementById('login-help-form').hidden,true);assert.equal(document.getElementById('password-reset-form').hidden,false);
 document.getElementById('reset-email').value='employee@example.test';
 document.getElementById('password-reset-form').dispatchEvent(new window.Event('submit'));await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls[0].url,'/login-support-api/verification');assert.deepEqual(JSON.parse(calls[0].options.body),{email:'employee@example.test'});
 assert.equal(calls.some(call=>call.url==='/login-support-api/request'),false);
 document.getElementById('success-manual-help').onclick();
 assert.equal(document.getElementById('login-help-form').hidden,false);assert.equal(document.getElementById('password-reset-form').hidden,true);
 assert.equal(document.getElementById('login-help-form').elements.email.value,'employee@example.test');
 document.getElementById('login-help-form').dispatchEvent(new window.Event('submit'));await new Promise(resolve=>setImmediate(resolve));
 const request=calls.find(call=>call.url==='/login-support-api/request');assert.equal(JSON.parse(request.options.body).issue,'verification-expired');
});

test('change default password opens the password change email action',async()=>{
 const {window,document,calls}=await helpFixture('change-password');
 assert.equal(document.getElementById('email-action-title').textContent,'Set or change your password');
 document.getElementById('reset-email').value='employee@example.test';document.getElementById('password-reset-form').dispatchEvent(new window.Event('submit'));await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls[0].url,'/auth-api/password-reset');assert.match(document.getElementById('email-success-message').textContent,/set or change your password/);
});

for(const issue of ['password','change-password'])test(issue+' shows delivery failure without losing email and lets the user retry',async()=>{
 let offline=true;
 const {window,document,calls}=await helpFixture(issue,()=>({ok:!offline,status:offline?503:200,json:async()=>offline?{error:'Unable to send the password change email right now. Please try again.'}:{sent:true}}));
 const form=document.getElementById('password-reset-form');document.getElementById('reset-email').value='employee@example.test';
 form.dispatchEvent(new window.Event('submit'));await new Promise(resolve=>setImmediate(resolve));
 assert.match(document.getElementById('reset-status').textContent,/Unable to send/);assert.equal(document.getElementById('reset-success').hidden,true);
 assert.equal(form.hidden,false);assert.equal(document.getElementById('reset-email').value,'employee@example.test');assert.equal(document.getElementById('send-reset').disabled,false);
 offline=false;form.dispatchEvent(new window.Event('submit'));await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,2);assert.equal(document.getElementById('reset-success').hidden,false);assert.equal(document.getElementById('reset-status').textContent,'');
});

test('lost passkey collects five required fields, hides the reason and preserves the selected recovery type',async()=>{
 const {window,document,calls}=await helpFixture('lost-passkey');const form=document.getElementById('login-help-form');
 assert.equal(form.hidden,false);assert.equal(document.getElementById('reason-field').hidden,true);assert.equal(form.elements.reason.required,false);
 for(const name of ['email','fullName','station','account','eid'])assert(form.elements[name].hasAttribute('required'));

 for(const [name,value]of Object.entries({email:'employee@example.test',fullName:'Different Name',station:'LAX',account:'MU',eid:'100001'}))form.elements[name].value=value;
 form.dispatchEvent(new window.Event('submit'));await new Promise(resolve=>setImmediate(resolve));
 assert.equal(JSON.parse(calls[0].options.body).issue,'lost-passkey');assert.match(document.getElementById('request-success-message').textContent,/only after you confirm/);
});

test('passkey reset link shows a confirmation button and resets only after the user clicks it',async()=>{
 let offline=true;
 const {document,calls}=await helpFixture('',()=>({ok:!offline,json:async()=>offline?{error:'Unable to reset; retry.'}:{reset:true}}),'#passkey-reset=test-token');
 assert.equal(document.getElementById('passkey-confirmation').hidden,false);assert.equal(document.getElementById('issue-picker').hidden,true);assert.equal(calls.length,0);
 await document.getElementById('confirm-passkey-reset').onclick();assert.match(document.getElementById('passkey-confirm-status').textContent,/retry/);
 assert.equal(document.getElementById('confirm-passkey-reset').disabled,false);assert.equal(document.getElementById('passkey-reset-signin').hidden,true);
 offline=false;await document.getElementById('confirm-passkey-reset').onclick();
 assert.equal(calls[1].url,'/login-support-api/passkey-confirm');assert.equal(JSON.parse(calls[1].options.body).token,'test-token');assert.equal(document.getElementById('passkey-reset-signin').hidden,false);
});

test('failed passkey reset exposes a separate account recreation request without deleting an account directly',async()=>{
 const {window,document,calls}=await helpFixture('lost-passkey');const form=document.getElementById('login-help-form');
 for(const [name,value]of Object.entries({email:'employee@example.test',fullName:'Different Name',station:'LAX',account:'MU',eid:'100001'}))form.elements[name].value=value;
 form.dispatchEvent(new window.Event('submit'));await new Promise(resolve=>setImmediate(resolve));
 assert.equal(document.getElementById('request-passkey-rebuild').hidden,false);document.getElementById('request-passkey-rebuild').onclick();
 assert.equal(document.getElementById('passkey-rebuild-option').hidden,false);assert.equal(form.hidden,false);assert.match(document.getElementById('request-description').textContent,/administrator/);
 form.dispatchEvent(new window.Event('submit'));await new Promise(resolve=>setImmediate(resolve));
 const first=JSON.parse(calls[0].options.body),second=JSON.parse(calls[1].options.body);assert.equal(second.issue,'passkey-rebuild');assert.notEqual(first.requestId,second.requestId);
 assert.match(document.getElementById('request-success-message').textContent,/administrator/);
});
