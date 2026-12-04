import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {sensitiveOperation} from '../server/security-policy.js';
import {createPasskeyStore} from '../server/passkey-store.js';
import {createAuthenticator,createPasskeyAuthenticator} from '../server/authentication.js';

test('Employee admin saves use a valid manager session past five minutes; security changes still require recent verification',async t=>{
 const initial=Date.now();let current=initial;
 const store=createPasskeyStore({filename:':memory:',origin:'https://has-station.com',now:()=>current,isPrivileged:()=>true});t.after(()=>store.close());
 const user={uid:'test-manager',authTime:Math.floor(initial/1000),emailVerified:true,provider:'password'};
 const token='isolated-test-token';
 store.db.prepare('INSERT INTO passkey_sessions(id,uid,auth_time,kind,created,expires,last_activity,verified_at,factor) VALUES(?,?,?,?,?,?,?,?,?)').run(crypto.createHash('sha256').update(token).digest('hex'),user.uid,user.authTime,'full',initial,initial+8*3600000,initial,initial,'passkey');
 const authenticate=createPasskeyAuthenticator(createAuthenticator(async()=>user),store,req=>req.token);
 const gate=async(path,value=token)=>{const authenticated=await authenticate({token:value});if(sensitiveOperation(path,'POST'))store.recentPasskey(authenticated,value);return authenticated;};
 current+=6*60000;
 assert.equal((await gate('/employee-admin-api/pbb')).uid,user.uid);
 assert.equal((await gate('/employee-admin-api/pbb/')).uid,user.uid);
 for(const path of ['/employee-admin-api','/employee-admin-api/organization','/employee-admin-api/organization/account-status'])assert.equal((await gate(path)).uid,user.uid,path);
 for(const path of ['/employee-admin-api/organization/passkey-authorization/someone','/employee-security-api/password-reset/someone','/profile-api'])await assert.rejects(gate(path),{code:'PASSKEY_REAUTH_REQUIRED'},path);
 await assert.rejects(gate('/employee-admin-api/pbb',''),{code:'PASSKEY_REQUIRED'});
 current=initial+15*60000;
 await assert.rejects(gate('/employee-admin-api/pbb'),{code:'PASSKEY_REQUIRED'});
});
