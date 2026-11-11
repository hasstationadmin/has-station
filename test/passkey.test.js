import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { encodeCBOR } from '@levischuck/tiny-cbor';
import express from 'express';
import { createPasskeyStore } from '../server/passkey-store.js';
import { createAuthenticator, createPasskeyAuthenticator } from '../server/authentication.js';
import { passkeyRoutes, passkeyToken } from '../server/passkey-routes.js';

const origin = 'https://has-station.com';
const hash = value => crypto.createHash('sha256').update(value).digest();
const b64 = value => Buffer.from(value).toString('base64url');

test('ordinary idle timeout is 30 minutes and status/background checks do not extend it', async t => {
  const f=fixture(); t.after(()=>f.store.close()); const first=await f.enroll();
  for(let i=0;i<5;i++){f.advance(5*60000);assert.equal(f.store.status(f.user,first.token).verified,true);}
  f.advance(5*60000);
  assert.equal(f.store.validSession(f.user,first.token),false);
  assert.throws(()=>f.store.activity(f.user,first.token),{code:'PASSKEY_REQUIRED'});
});

test('administrative accounts expire after 15 minutes of inactivity', async t => {
  const f=fixture(true);t.after(()=>f.store.close());const first=await f.enroll();
  f.advance(14*60000);assert.equal(f.store.validSession(f.user,first.token),true);
  f.advance(60000);assert.equal(f.store.validSession(f.user,first.token),false);
});

test('foreground activity renews idle time but cannot extend the eight-hour overall limit', async t => {
  const f=fixture();t.after(()=>f.store.close());const first=await f.enroll();
  const absolute=f.store.db.prepare('SELECT expires FROM passkey_sessions WHERE id=?').get(crypto.createHash('sha256').update(first.token).digest('hex')).expires;
  for(let i=0;i<23;i++) {f.advance(20*60000);assert.equal(f.store.activity(f.user,first.token).expires,absolute);}
  f.advance(20*60000);assert.equal(f.store.validSession(f.user,first.token),false);
});

test('sensitive operations require a recent passkey and legacy OTP cannot satisfy that gate', async t => {
  const f=fixture();t.after(()=>f.store.close());const first=await f.enroll();
  f.store.recentPasskey(f.user,first.token);
  f.advance(300000);
  assert.throws(()=>f.store.recentPasskey(f.user,first.token),{code:'PASSKEY_REAUTH_REQUIRED'});
  f.user.authTime+=300;
  const oldToken='retired-totp-token';
  const time=Date.now()+300000;
  f.store.db.prepare('INSERT INTO passkey_sessions(id,uid,auth_time,kind,created,expires,last_activity,verified_at,factor) VALUES(?,?,?,?,?,?,?,?,?)').run(crypto.createHash('sha256').update(oldToken).digest('hex'),f.user.uid,f.user.authTime,'full',time,time+3600000,time,time,'totp');
  assert.equal(f.store.validSession(f.user,oldToken),false);
  assert.throws(()=>f.store.recentPasskey(f.user,oldToken),{code:'PASSKEY_REAUTH_REQUIRED'});
});

test('passwordless accounts manage backup keys without reentering a password and preserve the session deadline', async t => {
  const f=fixture();t.after(()=>f.store.close());const first=await f.enroll();
  f.advance(3600000);
  const request=await f.store.loginOptions(f.flow);
  const signed=await f.store.login(f.flow,{requestId:request.requestId,response:first.d.authenticate(request.options)});
  const user={...f.user,provider:'passkey',authTime:f.user.authTime+3600};
  const deadline=f.store.expiresAt(user,signed.token);
  const backup=device(),options=await f.store.registrationOptions(user,f.flow,signed.token);
  const result=await f.store.register(user,f.flow,signed.token,{requestId:options.requestId,response:backup.register(options.options),name:'Backup key'});
  assert.equal(f.store.list(user,result.token).credentials.length,2);
  assert.equal(f.store.expiresAt(user,result.token),deadline);
  assert.equal(f.store.status(user,result.token).authenticator,false);
});

test('an authorization expires, revocation invalidates pending challenges, and audit mail contains no recovery secrets', async t => {
  const f=fixture();t.after(()=>f.store.close());
  f.store.authorizeEnrollment(f.user.uid,'hr-operator','Verified in person; ticket TEST-002');
  f.advance(86400001);f.user.authTime=Math.floor(Date.now()/1000)+86401;
  await assert.rejects(f.store.registrationOptions(f.user,f.flow,''),{code:'ENROLLMENT_APPROVAL_REQUIRED'});
  f.user.authTime-=1;
  const first=await f.enroll();
  const pending=await f.store.authenticationOptions(f.user,f.flow);
  f.store.revokeSessions(f.user.uid,'security-operator');
  assert.equal(f.store.validSession(f.user,first.token),false);
  await assert.rejects(f.store.authenticate(f.user,f.flow,{requestId:pending.requestId,response:first.d.authenticate(pending.options)}),{code:'CHALLENGE_EXPIRED'});
  const mail=JSON.stringify(f.store.db.prepare('SELECT * FROM passkey_security_mail').all());
  assert.equal(first.recoveryCodes.some(code=>mail.includes(code)),false);
  assert.match(mail,/passkey_registered/);
});
function device() {
  const keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = keys.publicKey.export({ format: 'jwk' });
  const id = crypto.randomBytes(32);
  const cose = encodeCBOR(new Map([[1,2],[3,-7],[-1,1],[-2,new Uint8Array(Buffer.from(jwk.x,'base64url'))],[-3,new Uint8Array(Buffer.from(jwk.y,'base64url'))]]));
  return {
    id: b64(id),
    register(options, overrides = {}) {
      const client = Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: options.challenge, origin, ...overrides.client }));
      const header = Buffer.alloc(37); hash('has-station.com').copy(header); header[32] = overrides.flags ?? 0x45;
      const length = Buffer.alloc(2); length.writeUInt16BE(id.length);
      const auth = Buffer.concat([header, Buffer.alloc(16), length, id, Buffer.from(cose)]);
      return { id: b64(id), rawId: b64(id), type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b64(client), attestationObject: b64(encodeCBOR(new Map([['fmt','none'],['attStmt',new Map()],['authData',new Uint8Array(auth)]]))), transports: ['internal'] } };
    },
    authenticate(options, counter = 1, overrides = {}) {
      const client = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: options.challenge, origin, ...overrides.client }));
      const auth = Buffer.alloc(37); hash(overrides.rpID || 'has-station.com').copy(auth); auth[32] = overrides.flags ?? 5; auth.writeUInt32BE(counter,33);
      const signature = crypto.sign('sha256', Buffer.concat([auth,hash(client)]), overrides.privateKey || keys.privateKey);
      return { id: b64(id), rawId: b64(id), type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b64(client), authenticatorData: b64(auth), signature: b64(signature) } };
    },
  };
}
function fixture(privileged = false, allowInitialEnrollment = () => false) {
  let now = Date.now();
  const user = { uid: 'user-a', email: 'staff@example.invalid', emailVerified: true, authTime: Math.floor(now/1000) };
  const store = createPasskeyStore({ filename: ':memory:', origin, now: () => now, isPrivileged: () => privileged, allowInitialEnrollment });
  const flow = 'browser-a';
  const enrollAuthenticator = async () => {
    store.authorizeEnrollment(user.uid,'hr-operator','In-person verification; ticket TEST-LEGACY-MIGRATION');
    return {};
  };
  const enroll = async (d = device(), token) => {
    if (!store.status(user, token || '').enrolled && !store.status(user, token || '').authenticator && !store.status(user, token || '').recovery) store.authorizeEnrollment(user.uid, 'hr-operator', 'In-person identity check; ticket TEST-001');
    const request = await store.registrationOptions(user, flow, token);
    return { d, ...(await store.register(user, flow, token, { requestId: request.requestId, response: d.register(request.options), name: 'Phone' })) };
  };
  return { store, user, flow, enroll, enrollAuthenticator, advance: ms => { now += ms; } };
}

test('passwordless passkey login verifies a real signature without a password identity', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const first = await f.enroll();
  f.advance(3600000);
  const request = await f.store.loginOptions(f.flow);
  assert.equal(request.options.userVerification, 'required');
  assert.equal(request.options.allowCredentials?.length || 0, 0);
  const response = first.d.authenticate(request.options);
  await assert.rejects(f.store.login('other-browser', { requestId: request.requestId, response }), { code: 'CHALLENGE_EXPIRED' });
  const result = await f.store.login(f.flow, { requestId: request.requestId, response });
  assert.equal(result.uid, f.user.uid);
  const user = { ...f.user, provider: 'passkey', authTime: f.user.authTime + 3601 };
  assert.equal(f.store.validSession(user, result.token), true);
  assert.equal(f.store.status(user, result.token).verified, true);
  assert.equal(f.store.validSession(f.user, result.token), false);
  await assert.rejects(f.store.login(f.flow, { requestId: request.requestId, response }), { code: 'CHALLENGE_EXPIRED' });
  f.store.logout(result.token);
  assert.equal(f.store.validSession(user, result.token), false);
});

test('passwordless login rejects missing user verification, wrong origins, expired challenges and removed credentials', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const first = await f.enroll();
  for (const overrides of [{ flags: 1 }, { client: { origin: 'https://evil.invalid' } }, { rpID: 'evil.invalid' }]) {
    const request = await f.store.loginOptions(f.flow);
    await assert.rejects(f.store.login(f.flow, { requestId: request.requestId, response: first.d.authenticate(request.options, 1, overrides) }), /Verification failed/);
  }
  const expired = await f.store.loginOptions(f.flow);
  f.advance(300001);
  await assert.rejects(f.store.login(f.flow, { requestId: expired.requestId, response: first.d.authenticate(expired.options) }), { code: 'CHALLENGE_EXPIRED' });
  const removed = await f.store.loginOptions(f.flow);
  f.store.reset(f.user.uid, 'operator', 'Verified employee identity via established company channel');
  await assert.rejects(f.store.login(f.flow, { requestId: removed.requestId, response: first.d.authenticate(removed.options) }), { code: 'PASSKEY_NOT_REGISTERED' });
});

test('real WebAuthn registration, signature verification and credential counters', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const first = await f.enroll();
  assert.equal(first.recoveryCodes.length, 8);
  assert.equal(f.store.validSession(f.user, first.token), true);
  assert.equal(f.store.validSession({ ...f.user, authTime: f.user.authTime+1 }, first.token), false);
  assert.equal(f.store.validSession({ ...f.user, uid: 'someone-else' }, first.token), false);
  assert.equal(f.store.db.prepare('SELECT hash FROM passkey_recovery LIMIT 1').get().hash.includes(first.recoveryCodes[0]), false);
  const request = await f.store.authenticationOptions(f.user, f.flow);
  const assertion = first.d.authenticate(request.options);
  const result = await f.store.authenticate(f.user, f.flow, { requestId: request.requestId, response: assertion });
  assert.equal(f.store.validSession(f.user, result.token), true);
  await assert.rejects(f.store.authenticate(f.user, f.flow, { requestId: request.requestId, response: assertion }), { code: 'CHALLENGE_EXPIRED' });
  const next = await f.store.authenticationOptions(f.user, f.flow);
  await assert.rejects(f.store.authenticate(f.user, f.flow, { requestId: next.requestId, response: first.d.authenticate(next.options,1) }), /Verification failed/);
});

test('first passkey requires a documented grant, never Authenticator enrollment', async t => {
  const f = fixture(); t.after(() => f.store.close());
  await assert.rejects(f.store.registrationOptions(f.user,f.flow,''), {code:'ENROLLMENT_APPROVAL_REQUIRED'});
  assert.equal(typeof f.store.beginTotp,'undefined');
  const first = await f.enroll();
  assert.equal(f.store.status(f.user,first.token).authenticator,false);
  assert.equal(f.store.validSession(f.user,first.token),true);
  assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM passkey_enrollment_grants').get().n,0);
});

test('registration rejects wrong origins and missing device user verification', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const auth = await f.enrollAuthenticator();
  for (const overrides of [{ client: { origin: 'https://evil.invalid' } }, { flags: 0x41 }]) {
    const d = device(), request = await f.store.registrationOptions(f.user, f.flow, auth.token);
    await assert.rejects(f.store.register(f.user, f.flow, auth.token, { requestId: request.requestId, response: d.register(request.options,overrides) }), /Verification failed/);
  }
  assert.equal(f.store.status(f.user,'').enrolled, false);
});

test('reopening enrollment does not invalidate the first challenge and concurrent enrollment cannot overwrite it', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const auth = await f.enrollAuthenticator();
  const first = await f.store.registrationOptions(f.user,f.flow,auth.token);
  const second = await f.store.registrationOptions(f.user,f.flow,auth.token);
  const a = device(), b = device();
  const results = await Promise.allSettled([
    f.store.register(f.user,f.flow,auth.token,{requestId:first.requestId,response:a.register(first.options)}),
    f.store.register(f.user,f.flow,auth.token,{requestId:second.requestId,response:b.register(second.options)}),
  ]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.find(r=>r.status==='rejected').reason.code,'PASSKEY_REQUIRED');
  assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM passkey_credentials').get().n,1);
});

test('authentication binds challenge to browser, identity, RP and valid signatures', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const first = await f.enroll();
  const request = await f.store.authenticationOptions(f.user, f.flow);
  const body = { requestId: request.requestId, response: first.d.authenticate(request.options) };
  await assert.rejects(f.store.authenticate(f.user, 'other-browser', body), { code: 'CHALLENGE_EXPIRED' });
  await assert.rejects(f.store.authenticate({ ...f.user, uid: 'other' }, f.flow, body), { code: 'CHALLENGE_EXPIRED' });
  await f.store.authenticate(f.user,f.flow,body);
  for (const overrides of [{ client: { origin: 'https://evil.invalid' } }, { rpID: 'evil.invalid' }, { flags: 1 }, { privateKey: crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey }]) {
    const request = await f.store.authenticationOptions(f.user,f.flow);
    await assert.rejects(f.store.authenticate(f.user,f.flow,{ requestId: request.requestId, response: first.d.authenticate(request.options,2,overrides) }), /Verification failed/);
  }
});

test('recovery codes are single use and only unlock replacement enrollment', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const first = await f.enroll();
  await assert.rejects(f.store.registrationOptions(f.user,f.flow,''), { code: 'PASSKEY_REAUTH_REQUIRED' });
  const recovered = f.store.recover(f.user,first.recoveryCodes[0]);
  assert.equal(f.store.validSession(f.user, recovered.token), false);
  assert.equal(f.store.validSession(f.user, first.token), false);
  assert.throws(() => f.store.list(f.user,recovered.token), { code: 'PASSKEY_REAUTH_REQUIRED' });
  assert.throws(() => f.store.recover(f.user,first.recoveryCodes[0]), /Verification failed/);
  const replacement = await f.enroll(device(),recovered.token);
  assert.equal(replacement.recoveryCodes.length, 8);
  assert.equal(f.store.validSession(f.user,replacement.token), true);
  assert.equal(f.store.status(f.user,recovered.token).recovery, false);
  const list = f.store.list(f.user,replacement.token);
  assert.equal(list.credentials.length,1);
  assert.equal(list.credentials[0].id,replacement.d.id);
  assert.throws(() => f.store.remove(f.user,replacement.token,replacement.d.id), /last passkey/);
  const codes = f.store.rotateRecovery(f.user,replacement.token);
  assert.equal(codes.length,8);
  assert.throws(() => f.store.recover(f.user,first.recoveryCodes[1]), /Verification failed/);
  f.store.recover(f.user,codes[0]);
});

test('expiry, stale first-step login, reset and cross-user credential removal', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const first = await f.enroll();
  const pending = await f.store.authenticationOptions(f.user,f.flow);
  f.store.reset(f.user.uid,'verified-operator','Verified employee via established company channel');
  assert.equal(f.store.validSession(f.user,first.token),false);
  assert.throws(() => f.store.recover(f.user,first.recoveryCodes[0]), {code:'REAUTH_REQUIRED'});
  await assert.rejects(f.store.authenticate(f.user,f.flow,{requestId:pending.requestId,response:first.d.authenticate(pending.options)}),{code:'REAUTH_REQUIRED'});
  await assert.rejects(f.store.registrationOptions(f.user,f.flow,''), {code:'REAUTH_REQUIRED'});
  f.advance(1000); f.user.authTime += 1;
  const replacement = await f.enroll();
  assert.equal(f.store.validSession(f.user,replacement.token),true);
  f.advance(301000);
  await assert.rejects(f.store.authenticationOptions(f.user,f.flow), {code:'REAUTH_REQUIRED'});
  assert.throws(() => f.store.rotateRecovery(f.user,replacement.token), {code:'PASSKEY_REAUTH_REQUIRED'});
  f.advance(8*3600000);
  assert.equal(f.store.validSession(f.user,replacement.token),false);
});

test('another device can add its own passkey after a recent second factor', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const phone = await f.enroll();
  await assert.rejects(f.store.registrationOptions(f.user, f.flow, ''), { code: 'PASSKEY_REAUTH_REQUIRED' });
  const computer = device();
  const request = await f.store.registrationOptions(f.user, f.flow, phone.token);
  assert.equal(request.options.authenticatorSelection.residentKey, 'required');
  assert.equal(request.options.authenticatorSelection.userVerification, 'required');
  assert.equal(request.options.authenticatorSelection.authenticatorAttachment, undefined);
  assert.equal(request.options.excludeCredentials.some(item => item.id === phone.d.id), true);
  const added = await f.store.register(f.user, f.flow, phone.token, { requestId: request.requestId, response: computer.register(request.options), name: 'Office computer' });
  assert.equal(added.credentialId, computer.id);
  assert.equal(f.store.list(f.user, added.token).credentials.length, 2);
  const signIn = await f.store.authenticationOptions(f.user, f.flow);
  assert.equal(signIn.options.userVerification, 'required');
  await f.store.authenticate(f.user, f.flow, { requestId: signIn.requestId, response: computer.authenticate(signIn.options) });
  const listed = f.store.list(f.user, added.token);
  assert.equal(listed.credentials.find(item => item.id === computer.id).lastUsed > 0, true);
  f.advance(601000);
  await assert.rejects(f.store.registrationOptions(f.user, f.flow, added.token), { code: 'PASSKEY_REAUTH_REQUIRED' });
});

test('passwordless HTTP routes enforce origin and flow binding, issue a cookie and check account eligibility', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const first = await f.enroll();
  let issued = 0, deny = false;
  const app = express(); app.use(express.json());
  app.use('/auth-api', passkeyRoutes({ primaryAuthenticate: async () => { throw Error('No password identity'); }, store: f.store, origin, issueLoginToken: async (uid, sessionHash) => {
    assert.equal(uid, f.user.uid); assert.match(sessionHash, /^[a-f0-9]{64}$/);
    if (deny) throw Error('Account disabled');
    issued++; return 'signed-custom-token';
  } }));
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const headers = { Origin: origin, 'Content-Type': 'application/json' };
  assert.equal((await fetch(base + '/auth-api/login/options', { method: 'POST', headers: { ...headers, Origin: 'https://evil.invalid' }, body: '{}' })).status, 403);
  const options = await fetch(base + '/auth-api/login/options', { method: 'POST', headers, body: '{}' });
  const request = await options.json();
  headers.Cookie = options.headers.getSetCookie().find(value => value.startsWith('__Host-has_passkey_flow=')).split(';')[0];
  const body = JSON.stringify({ requestId: request.requestId, response: first.d.authenticate(request.options) });
  const verified = await fetch(base + '/auth-api/login/verify', { method: 'POST', headers, body });
  assert.equal(verified.status, 200);
  assert.equal((await verified.json()).customToken, 'signed-custom-token');
  assert.match(verified.headers.get('set-cookie'), /__Host-has_passkey=/);
  assert.match(verified.headers.get('set-cookie'), /HttpOnly/);
  assert.match(verified.headers.get('set-cookie'), /Secure/);
  assert.equal(issued, 1);
  assert.equal((await fetch(base + '/auth-api/login/verify', { method: 'POST', headers, body })).status, 400);
  deny = true;
  const next = await (await fetch(base + '/auth-api/login/options', { method: 'POST', headers, body: '{}' })).json();
  const before = f.store.db.prepare('SELECT count(*) AS n FROM passkey_sessions').get().n;
  const denied = await fetch(base + '/auth-api/login/verify', { method: 'POST', headers, body: JSON.stringify({ requestId: next.requestId, response: first.d.authenticate(next.options, 2) }) });
  assert.equal(denied.status, 401);
  assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM passkey_sessions').get().n, before);
  await f.enroll(device(), first.token);
  f.store.remove(f.user, first.token, first.d.id);
  const removed = await (await fetch(base + '/auth-api/login/options', { method: 'POST', headers, body: '{}' })).json();
  const missing = await fetch(base + '/auth-api/login/verify', { method: 'POST', headers, body: JSON.stringify({ requestId: removed.requestId, response: first.d.authenticate(removed.options, 3) }) });
  assert.equal(missing.status, 401);
  const missingBody = await missing.json();
  assert.equal(missingBody.code, 'PASSKEY_NOT_REGISTERED');
  assert.match(missingBody.error, /no longer linked/);
  assert.equal(issued, 1);
});

test('HTTP routes enforce primary auth, CSRF, cookie flags and second step on business APIs', async t => {
  const f = fixture(); t.after(() => f.store.close());
  const app = express(); app.use(express.json());
  const primary = createAuthenticator(async req => { if(req.get('Authorization')!=='Bearer password-token')throw Error('Missing identity');return f.user; });
  const authenticate = createPasskeyAuthenticator(primary,f.store,passkeyToken);
  app.use('/auth-api',passkeyRoutes({primaryAuthenticate:primary,store:f.store,origin}));
  app.get('/business-api',async(req,res)=>{try{await authenticate(req);res.json({ok:true});}catch(e){res.status(e.status||401).json({code:e.code});}});
  const server = await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const headers={Authorization:'Bearer password-token'};
  assert.equal((await fetch(base+'/auth-api/status')).status,401);
  assert.equal((await fetch(base+'/business-api',{headers})).status,401);
  const retired=await fetch(base+'/auth-api/totp/verify',{method:'POST',headers:{...headers,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({code:'123456'})});
  assert.equal(retired.status,410);
  assert.equal((await retired.json()).code,'AUTHENTICATOR_RETIRED');
  const status=await fetch(base+'/auth-api/status',{headers});
  assert.equal((await status.json()).verified,false);
  assert.match(status.headers.get('set-cookie'),/HttpOnly/);
  assert.match(status.headers.get('set-cookie'),/Secure/);
  assert.match(status.headers.get('set-cookie'),/SameSite=Strict/);
  assert.equal((await fetch(base+'/auth-api/register/options',{method:'POST',headers:{...headers,Origin:'https://evil.invalid'}})).status,403);
  assert.equal((await fetch(base+'/auth-api/register/options',{method:'POST',headers})).status,403);
  const first=await f.enroll();
  assert.equal((await fetch(base+'/business-api',{headers:{...headers,Cookie:'__Host-has_passkey='+first.token}})).status,200);
  const recovery=f.store.recover(f.user,first.recoveryCodes[0]);
  assert.equal((await fetch(base+'/business-api',{headers:{...headers,Cookie:'__Host-has_passkey='+recovery.token}})).status,401);
});

test('managed employee can create a first passkey without a separate grant and creation still completes real WebAuthn verification',async t=>{const f=fixture(false,()=>true);t.after(()=>f.store.close());f.user.provider='password';assert.equal(f.store.status(f.user,'').enrollmentApproved,true);const d=device(),request=await f.store.registrationOptions(f.user,f.flow,'');const result=await f.store.register(f.user,f.flow,'',{requestId:request.requestId,response:d.register(request.options),name:'Employee phone'});assert.equal(f.store.validSession(f.user,result.token),true);assert.equal(f.store.db.prepare('SELECT COUNT(*) AS n FROM passkey_enrollment_grants').get().n,0);assert.equal(f.store.db.prepare("SELECT COUNT(*) AS n FROM passkey_audit WHERE action='employee_account_first_enrollment'").get().n,1);await assert.rejects(f.store.registrationOptions(f.user,f.flow,''),{code:'PASSKEY_REAUTH_REQUIRED'});});

test('initial enrollment policy rejects unverified, stale, unknown, prior-enrolled and reset accounts',async t=>{const f=fixture(false,()=>true);t.after(()=>f.store.close());f.user.provider='password';f.user.emailVerified=false;assert.equal(f.store.status(f.user,'').enrollmentApproved,false);await assert.rejects(f.store.registrationOptions(f.user,f.flow,''),{code:'ENROLLMENT_APPROVAL_REQUIRED'});f.user.emailVerified=true;f.advance(301000);await assert.rejects(f.store.registrationOptions(f.user,f.flow,''),{code:'REAUTH_REQUIRED'});f.user.authTime+=302;f.store.db.prepare("INSERT INTO passkey_audit(uid,action,actor,at) VALUES(?,'passkey_registered',?,?)").run(f.user.uid,f.user.uid,Date.now());assert.equal(f.store.status(f.user,'').enrollmentApproved,false);await assert.rejects(f.store.registrationOptions(f.user,f.flow,''),{code:'ENROLLMENT_APPROVAL_REQUIRED'});f.store.db.prepare('DELETE FROM passkey_audit').run();f.store.db.prepare('INSERT INTO passkey_accounts(uid,epoch,reset_after) VALUES(?,1,1)').run(f.user.uid);assert.equal(f.store.status(f.user,'').enrollmentApproved,false);});

test('employee eligibility is rechecked after enrollment begins',async t=>{let eligible=true;const f=fixture(false,()=>eligible);t.after(()=>f.store.close());f.user.provider='password';const d=device(),request=await f.store.registrationOptions(f.user,f.flow,'');eligible=false;await assert.rejects(f.store.register(f.user,f.flow,'',{requestId:request.requestId,response:d.register(request.options),name:'Phone'}),{code:'ENROLLMENT_APPROVAL_REQUIRED'});assert.equal(f.store.status(f.user,'').enrolled,false);f.user.enrollmentApproved=true;assert.equal(f.store.status(f.user,'').enrollmentApproved,false);});

