import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{createMufcSso}=require('../server/mufc-sso.cjs');
function fixture(){
 let clock=Date.parse('2026-11-10T00:00:00Z');
 const person={id:'employee',loginId:'person@example.test',station:'LAX',account:'MU'};
 const claims={native:{uid:'native-user',firebase:{sign_in_provider:'password'}},passkey:{uid:'native-user',hasPasskeyLogin:true,firebase:{sign_in_provider:'custom'}},bridge:{uid:'bridge-user',mufcWorkspace:true,firebase:{sign_in_provider:'custom'}}};
 const service=createMufcSso({firebase:{verifyIdToken:async token=>{if(!claims[token])throw Error('Invalid token');return claims[token];},getUserByEmail:async()=>({uid:'bridge-user',email:person.loginId,emailVerified:true}),createCustomToken:async()=> 'test-custom-token'},employees:{get:()=>({employees:[person]}),db:{prepare:()=>({get:()=>({employee_id:person.id})})}},blocked:()=>false,groups:{belongs:()=>true},fetch:async()=>({ok:true,json:async()=>({accounts:[{station:'LAX',account:'MU'}]})}),now:()=>clock});
 const request=(token,cookie='expired-cookie',path='/profile-api')=>({headers:{cookie:'__Host-mufc_session='+cookie},method:'GET',originalUrl:path,get:header=>header==='Authorization'?'Bearer '+token:undefined});
 return {service,request,advance:ms=>{clock+=ms;},sourceToken:()=> 'header.'+Buffer.from(JSON.stringify({sub:'source-user',email:person.loginId,auth_time:clock/1000,exp:clock/1000+3600})).toString('base64url')+'.signature'};
}
test('expired MUFC cookie does not intercept password or passkey HAS sign-in',async()=>{
 const f=fixture();try{for(const token of ['native','passkey'])assert.equal(await f.service.authenticate(f.request(token)),null);}finally{f.service.close();}
});
test('expired MUFC sign-in still fails and invalid identity tokens cannot bypass verification',async()=>{
 const f=fixture();try{await assert.rejects(f.service.authenticate(f.request('bridge')),error=>error.status===401);await assert.rejects(f.service.authenticate(f.request('forged')),/Invalid token/);}finally{f.service.close();}
});
test('valid MUFC session keeps its identity, permitted pages and expiry restrictions',async()=>{
 const f=fixture();try{
  const start=await f.service.begin(f.sourceToken(),'pbb'),code=new URL(start.url).hash.slice('#code='.length),session=await f.service.redeem(code);
  assert.equal((await f.service.authenticate(f.request('bridge',session.cookie))).uid,'bridge-user');
  assert.equal(await f.service.authenticate(f.request('native',session.cookie,'/uniform-api')),null);
  await assert.rejects(f.service.authenticate(f.request('bridge',session.cookie,'/uniform-api')),error=>error.status===403);
  f.advance(16*60000);await assert.rejects(f.service.authenticate(f.request('bridge',session.cookie)),error=>error.status===401);
 }finally{f.service.close();}
});
