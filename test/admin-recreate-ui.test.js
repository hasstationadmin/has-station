import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {parseHTML} from 'linkedom';
for(const confirmed of [true,false])test('Re-Create '+(confirmed?'runs recreation and reports the Welcome Email':'can be cancelled before deletion'),async()=>{
 const {window,document}=parseHTML('<html><body><div id="employee"></div></body></html>'),calls=[];
 const viewer={uid:'owner',getIdToken:async()=> 'token'};window.firebase={auth:()=>({currentUser:viewer})};
 const data={email:'employee@example.test',emailVerified:true,credentialCount:0,issues:[],history:[],passkeys:[],canReCreate:true};
 vm.runInNewContext(fs.readFileSync(new URL('../migration-runtime/has/public/employee-login-support.js',import.meta.url),'utf8'),{document,window,Event:window.Event,crypto,confirm:()=>confirmed,setTimeout,fetch:async(url,options)=>{
  calls.push({url,options});return {ok:true,json:async()=>url.includes('/recreate/')?options.method==='POST'?{state:'completed',email:data.email,welcomeEmailSent:true}:{email:data.email,version:'current'}:data};
 }});
 const event=new window.Event('employee-login-support-selected');event.detail={id:'employee',root:document.getElementById('employee'),canStart:()=>true};window.dispatchEvent(event);await new Promise(resolve=>setImmediate(resolve));
 const button=[...document.querySelectorAll('button')].find(button=>button.textContent==='Re-Create');assert(button);await button.onclick();
 const post=calls.find(call=>call.options.method==='POST');
 if(confirmed){assert(post);assert.equal(JSON.parse(post.options.body).version,'current');assert.equal(JSON.parse(post.options.body).confirmation,data.email);assert.match(document.querySelector('.employee-login-support').textContent,/Welcome Email sent/);}
 else assert.equal(post,undefined);
});
