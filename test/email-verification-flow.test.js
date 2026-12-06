import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {createEmailVerificationFlow} from '../server/email-verification-flow.js';
function fixture(verified=false){
 const calls=[],user={email:'employee@example.test',emailVerified:verified,metadata:{}},resolve=createEmailVerificationFlow({firebase:{getUserByEmail:async()=>user,generatePasswordResetLink:async()=>'https://has-station.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=fresh'},apiKey:'public-key',authDomain:'has-station.firebaseapp.com',request:async(url,options)=>{
  const body=JSON.parse(options.body);calls.push({url,body});
  if(body.oobCode==='expired')return {ok:false,json:async()=>({error:{message:'EXPIRED_OOB_CODE'}})};
  if(url.includes('accounts:update')){user.emailVerified=true;return {ok:true,json:async()=>({email:user.email})};}
  return {ok:true,json:async()=>({requestType:body.oobCode==='reset'?'PASSWORD_RESET':'VERIFY_EMAIL',email:body.oobCode==='other'?'other@example.test':user.email})};
 }});return {calls,user,resolve};
}
const setupCode=result=>{const url=new URL(result.passwordSetupUrl);assert.equal(url.origin+url.pathname,'https://has-station.com/reset-password.html');return new URLSearchParams(url.hash.slice(1)).get('oobCode');};
test('first verification requires confirmation and then returns password setup directly',async()=>{
 const f=fixture();assert.deepEqual(await f.resolve({passwordCode:'reset',verificationCode:'verify'}),{verified:false});
 const result=await f.resolve({passwordCode:'reset',verificationCode:'verify',complete:true});assert(result.verified);
 assert.equal(setupCode(result),'reset');
});
test('already verified email skips the consumed verification code and goes straight to password setup',async()=>{
 const f=fixture(true),result=await f.resolve({passwordCode:'reset',verificationCode:'expired'});
 assert(result.verified);assert.equal(setupCode(result),'reset');assert(!f.calls.some(call=>call.url.includes('accounts:update')));
});
test('an expired password link still verifies with a valid verification link and issues a fresh password link',async()=>{
 const f=fixture(),result=await f.resolve({passwordCode:'expired',verificationCode:'verify',complete:true});
 assert(result.verified);assert.equal(f.user.emailVerified,true);assert.equal(setupCode(result),'fresh');
});
test('mismatched email codes or two expired codes do not verify the email',async()=>{
 const f=fixture();await assert.rejects(f.resolve({passwordCode:'reset',verificationCode:'other',complete:true}),{status:400});
 await assert.rejects(f.resolve({passwordCode:'expired',verificationCode:'expired',complete:true}),{status:400});
 assert.equal(f.user.emailVerified,false);assert(!f.calls.some(call=>call.url.includes('accounts:update')));
});
for(const alreadyVerified of [false,true])test('verification page '+(alreadyVerified?'redirects immediately when verified':'goes to password setup after Complete verification'),async()=>{
 const {document}=parseHTML(fs.readFileSync(new URL('../migration-runtime/has/public/verify-email.html',import.meta.url),'utf8')),destinations=[];let complete=alreadyVerified;
 const hash='#'+new URLSearchParams({verification:'https://example.test/?oobCode=verify',setup:'https://example.test/?oobCode=reset'});
 vm.runInNewContext(fs.readFileSync(new URL('../migration-runtime/has/public/verify-email.js',import.meta.url),'utf8'),{document,URL,URLSearchParams,AbortSignal,location:{hash,replace:url=>destinations.push(url)},fetch:async(_,options)=>{if(JSON.parse(options.body).complete)complete=true;return {ok:true,json:async()=>complete?{verified:true,passwordSetupUrl:'https://has-station.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=reset'}:{verified:false}};}});
 await new Promise(resolve=>setImmediate(resolve));
 if(!alreadyVerified){assert.equal(destinations.length,0);assert.equal(document.getElementById('complete-verification').hidden,false);await document.getElementById('complete-verification').onclick();}
 assert.equal(destinations.length,1);assert.equal(new URL(destinations[0]).searchParams.get('mode'),'resetPassword');
});
test('after verification the same Welcome Email button still opens password setup once its codes are used up',async()=>{
 const Database=(await import('better-sqlite3')).default,db=new Database(':memory:'),user={email:'employee@example.test',emailVerified:false,metadata:{}},used=new Set();
 const resolve=createEmailVerificationFlow({db,firebase:{getUserByEmail:async()=>user,generatePasswordResetLink:async()=>'https://has-station.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=fresh'},apiKey:'k',authDomain:'has-station.firebaseapp.com',request:async(url,options)=>{
  const body=JSON.parse(options.body);if(body.oobCode==='reset'||used.has(body.oobCode))return {ok:false,json:async()=>({})};
  if(url.includes('accounts:update')){used.add(body.oobCode);user.emailVerified=true;return {ok:true,json:async()=>({email:user.email})};}
  return {ok:true,json:async()=>({requestType:'VERIFY_EMAIL',email:user.email})};
 }});
 assert.equal((await resolve({passwordCode:'reset',verificationCode:'verify',complete:true})).verified,true);
 const again=await resolve({passwordCode:'reset',verificationCode:'verify'});
 assert.equal(new URL(again.passwordSetupUrl).hash.includes('oobCode=fresh'),true);
 used.add('never-seen');await assert.rejects(resolve({passwordCode:'reset',verificationCode:'never-seen'}),{status:400});
 user.metadata.lastSignInTime='now';assert.deepEqual(await resolve({passwordCode:'reset',verificationCode:'verify'}),{verified:true,signIn:true});
});
