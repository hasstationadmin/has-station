import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { devicePasskeyName } from '../src/device-passkey-name.js';
import { runPasskeyCeremony } from '../src/passkey-ceremony.js';

async function loginFixture(result = { ok: true, body: { verified: true } }, localIds, overrides = {}) {
  const { window, document } = parseHTML(fs.readFileSync('migration-runtime/has/public/has-login.html', 'utf8'));
  const requests = [], destinations = [];
  let authChanged;
  const local = new Map();
  const session = new Map();
  if (overrides.mobilePasskeyEnabled !== undefined) local.set('has-mobile-passkey-enabled', overrides.mobilePasskeyEnabled ? '1' : '0');
  if (overrides.signedOut) session.set('has-passkey-auto-signout', '1');
  if (localIds !== undefined) local.set('has-device-passkeys:test-user', JSON.stringify(localIds));
  const localStorage = { get length() { return local.size; }, key: index => [...local.keys()][index] ?? null, getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, String(value)) };
  const sessionStorage = { getItem: key => session.get(key) ?? null, setItem: (key, value) => session.set(key, String(value)), removeItem: key => session.delete(key) };
  const user = { uid: 'test-user', getIdToken: async () => 'identity-token' };
  const context = {
    runPasskeyCeremony, WebAuthnAbortService: { cancelCeremony() {} },
    devicePasskeyName,
    navigator: { userAgent: overrides.userAgent || 'Desktop browser' },
    setTimeout, window, document, localStorage, sessionStorage, URLSearchParams, browserSupportsWebAuthn: () => true, startRegistration: overrides.startRegistration || (async () => ({})), startAuthentication: overrides.startAuthentication || (async () => ({})),
    location: { search: overrides.search || '?next=%2Fhas-report', replace: value => destinations.push(value) },
    initializeApp: () => ({}), getAuth: () => ({}),
    setPersistence: async () => {}, browserSessionPersistence: 'session',
    onAuthStateChanged: (_, callback) => { authChanged = callback; },
    signInWithEmailAndPassword: async () => ({ user }),
    signInWithCustomToken: async (_, token) => { assert.equal(token, 'passkey-custom-token'); return { user }; },
    sendEmailVerification: async () => {}, sendPasswordResetEmail: async () => {},
    fetch: async (url, options) => {
      if(url==='/login-support-api/verification')return {ok:true,json:async()=>({sent:true})};
      if(url==='/auth-api/resolve-login')return {ok:true,json:async()=>({email:'test@example.com'})};
      requests.push({ url, options });
      return url === '/__/firebase/init.json'
        ? { ok: true, json: async () => ({}) }
        : typeof result === 'function' ? result(url) : { ok: result.ok, json: async () => result.body };
    },
  };
  const source = fs.readFileSync('src/portal-login.js', 'utf8').replace(/^import .*;\r?\n/gm, '');
  await vm.runInNewContext(`(async () => {${source}\n})()`, context);
  return { document, requests, destinations, user, authChanged, local, session };
}
test('cancelled passkey creation explains the creation stage and offers Safari for Google App',async()=>{
 const f=await loginFixture(url=>({ok:true,json:async()=>url==='/auth-api/status'?{enrolled:false,verified:false,enrollmentApproved:true}:url.endsWith('/options')?{options:{},requestId:'create'}:{}}),[],{userAgent:'Google App GSA/448',startRegistration:async()=>{throw Object.assign(Error('Not allowed'),{name:'NotAllowedError'});}});
 await f.document.getElementById('has-login-form').onsubmit({preventDefault(){}});await f.document.getElementById('passkey-action').onclick();
 const message=f.document.getElementById('has-login-status').textContent;assert.match(message,/Passkey creation was cancelled or timed out/);assert.match(message,/Safari/);assert.doesNotMatch(message,/lost all passkeys|security reset/);assert.equal(f.requests.some(r=>r.url.endsWith('/register/verify')),false);
});

test('mobile passkey signs in with a custom token without submitting a password or second factor', async () => {
  const f = await loginFixture(url => ({ ok: true, json: async () => url === '/auth-api/login/options'
    ? { options: { challenge: 'challenge' }, requestId: 'login-request' }
    : url === '/auth-api/login/verify' ? { customToken: 'passkey-custom-token' } : { verified: true } }), [], { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' });
  assert.equal(f.document.getElementById('mobile-passkey-signin').disabled, false);
  await f.document.getElementById('mobile-passkey-signin').onclick();
  assert.deepEqual(f.destinations, ['/has-report']);
  assert.deepEqual(f.requests.map(r => r.url), ['/__/firebase/init.json', '/auth-api/login/options', '/auth-api/login/verify', '/auth-api/status']);
  assert.equal(f.requests[1].options.headers.Authorization, undefined);
  assert.equal(f.document.getElementById('has-login-password').value || '', '');
});

test('supported desktop offers a passkey card alongside its password login form', async () => {
  const f = await loginFixture();
  assert.ok(f.document.getElementById('mobile-passkey-signin'));
  assert.match(f.document.getElementById('mobile-passkey-signin').textContent, /Sign in with passkey/);
  assert.equal(f.document.getElementById('has-login-form').hidden, false);
});

test('a remembered phone automatically invokes Face ID once without a button click', async () => {
  let attempts = 0;
  const f = await loginFixture(url => ({ ok: true, json: async () => url === '/auth-api/login/options'
    ? { options: {}, requestId: 'request' } : url === '/auth-api/login/verify' ? { customToken: 'passkey-custom-token' } : { verified: true } }), [], {
    userAgent: 'iPhone', mobilePasskeyEnabled: true, startAuthentication: async () => { attempts++; return { id: 'phone' }; },
  });
  assert.ok(f.document.querySelector('#mobile-passkey-signin svg'));
  assert.match(f.document.getElementById('mobile-passkey-signin').getAttribute('aria-label'), /Face ID/);
  f.authChanged(null);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(attempts, 1);
  assert.deepEqual(f.destinations, ['/has-report']);
});

test('an automatic prompt rejected by the browser falls back to the icon without repeating', async () => {
  let attempts = 0;
  const f = await loginFixture(url => ({ ok: true, json: async () => ({ options: {}, requestId: 'request' }) }), [], {
    userAgent: 'iPhone', mobilePasskeyEnabled: true, startAuthentication: async () => { attempts++; throw Object.assign(new Error('Gesture needed'), { name: 'NotAllowedError' }); },
  });
  f.authChanged(null);
  await new Promise(resolve => setImmediate(resolve));
  f.authChanged(null);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(attempts, 1);
  assert.match(f.document.getElementById('has-login-status').textContent, /Tap the Face ID icon/);
  assert.equal(f.document.getElementById('has-login-status').classList.contains('has-login-error'), false);
  assert.equal(f.document.getElementById('mobile-passkey-signin').disabled, false);
  assert.equal(f.document.getElementById('has-signin').disabled, false);
});

test('explicit sign-out and unregistered phones do not trigger an automatic Face ID prompt', async () => {
  for (const settings of [{ mobilePasskeyEnabled: true, signedOut: true }, { mobilePasskeyEnabled: false }]) {
    const f = await loginFixture(undefined, [], { userAgent: 'iPhone', ...settings });
    f.authChanged(null);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.requests.some(request => request.url === '/auth-api/login/options'), false);
  }
});

test('a phone enrolled before automatic login can use its remembered local credential', async () => {
  const f = await loginFixture(url => ({ ok: true, json: async () => url === '/auth-api/login/options'
    ? { options: {}, requestId: 'request' } : url === '/auth-api/login/verify' ? { customToken: 'passkey-custom-token' } : { verified: true } }), ['old-phone'], { userAgent: 'iPhone' });
  f.authChanged(null);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.destinations, ['/has-report']);
});

test('canceling Face ID leaves password login usable without falsely claiming the passkey was removed', async () => {
  const f = await loginFixture(url => ({ ok: true, json: async () => ({ options: {}, requestId: 'request' }) }), [], {
    userAgent: 'iPhone', startAuthentication: async () => { throw Object.assign(new Error('Cancelled'), { name: 'NotAllowedError' }); },
  });
  await f.document.getElementById('mobile-passkey-signin').onclick();
  assert.equal(f.document.getElementById('mobile-passkey-recovery').hidden, true);
  assert.match(f.document.getElementById('has-login-status').textContent, /cancelled/);
  assert.equal(f.document.getElementById('has-signin').disabled, false);
  assert.deepEqual(f.destinations, []);
});

test('password sign-in enters only when the server confirms an existing passkey session', async () => {
  const f = await loginFixture();
  f.document.getElementById('has-login-password').value = 'test-password';
  await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  assert.deepEqual(f.destinations, ['/has-report']);
  assert.deepEqual(f.requests.map(r => r.url), ['/__/firebase/init.json', '/auth-api/status']);
  assert.equal(f.requests[1].options.headers.Authorization, 'Bearer identity-token');
  assert.equal(f.document.getElementById('has-login-password').value, '');
  assert.equal(f.document.getElementById('mfa-panel'), null);
});

test('unverified email and rejected identities stay on the login page', async () => {
  for (const code of ['EMAIL_VERIFICATION_REQUIRED', 'SIGN_IN_REQUIRED']) {
    const f = await loginFixture({ ok: false, body: { code, error: 'Sign-in blocked' } });
    await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
    assert.deepEqual(f.destinations, []);
    assert.equal(f.document.getElementById('verify-email').hidden, code !== 'EMAIL_VERIFICATION_REQUIRED');
    assert.equal(f.document.getElementById('has-login-status').textContent, code === 'EMAIL_VERIFICATION_REQUIRED' ? 'Verification email sent. Check your inbox and spam folder, then sign in again.' : 'Sign-in blocked');
  }
});

test('existing Firebase sessions also enter through the server identity check', async () => {
  const f = await loginFixture();
  f.authChanged(f.user);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.destinations, ['/has-report']);
});

test('first-time enrollment enters directly without recovery codes or a save step', async () => {
  const f = await loginFixture(url => ({ok:true,json:async()=>url === '/auth-api/status'
    ? {enrolled:false,verified:false,enrollmentApproved:true}
    : url === '/auth-api/register/options' ? {options:{},requestId:'request'} : {credentialId:'phone'}}));
  await f.document.getElementById('has-login-form').onsubmit({preventDefault(){}});
  await f.document.getElementById('passkey-action').onclick();
  assert.deepEqual(f.destinations,['/has-report']);
  for (const id of ['use-recovery','recovery-form','recovery-codes-panel','rotate-codes','download-codes']) assert.equal(f.document.getElementById(id),null);
  assert.equal(f.requests.some(r=>r.url.includes('/recovery')),false);
});

test('an existing password-only employee needs documented enrollment authorization', async () => {
  const f = await loginFixture({ok:true,body:{enrolled:false,authenticator:false,enrollmentApproved:false}});
  await f.document.getElementById('has-login-form').onsubmit({preventDefault(){}});
  assert.equal(f.document.getElementById('passkey-action').disabled,true);
  assert.match(f.document.getElementById('has-login-status').textContent,/administrator/);
  assert.equal(f.requests.some(r=>r.url.includes('/totp/')),false);
});

test('a passkey-only employee verifies without being sent to Authenticator setup', async () => {
  const f = await loginFixture(url=>({ok:true,json:async()=>url === '/auth-api/status'
    ? {enrolled:true,authenticator:false,credentialIds:['phone'],verified:false}
    : url === '/auth-api/authenticate/options' ? {options:{},requestId:'request'} : {}}),['phone']);
  await f.document.getElementById('has-login-form').onsubmit({preventDefault(){}});
  await f.document.getElementById('passkey-action').onclick();
  assert.deepEqual(f.destinations,['/has-report']);
  assert.equal(f.requests.some(r=>r.url.includes('/totp/')),false);
});

test('security management offers a backup security-key ceremony and protects the last passkey', async () => {
  let hints;
  const f=await loginFixture(url=>({ok:true,json:async()=>url==='/auth-api/status'
    ? {enrolled:true,verified:true,recentPasskey:true}
    : url==='/auth-api/credentials' ? {credentials:[{id:'phone',name:'Phone',created:Date.now()}],recoveryCodesRemaining:8}
    : url==='/auth-api/register/options' ? {options:{},requestId:'request'} : {credentialId:'key'}}),[],{
      search:'?security=passkeys',startRegistration:async({optionsJSON})=>{hints=optionsJSON.hints;return {};}});
  await f.document.getElementById('has-login-form').onsubmit({preventDefault(){}});
  assert.equal(f.document.querySelector('#passkey-list button').disabled,true);
  await f.document.getElementById('add-security-key').onclick();
  assert.equal(hints.join(','),'security-key');
});

test('sensitive-operation redirect requests a new passkey assertion from an old session', async () => {
  const f=await loginFixture({ok:true,body:{enrolled:true,verified:true,recentPasskey:false}},[],{search:'?reauth=1&next=%2Fhr'});
  await f.document.getElementById('has-login-form').onsubmit({preventDefault(){}});
  assert.deepEqual(f.destinations,[]);
  assert.equal(f.document.getElementById('passkey-panel').hidden,false);
});





test('retired Authenticator accounts see passkey setup rather than an OTP choice', async () => {
  const f=await loginFixture({ok:true,body:{enrolled:false,authenticator:false,enrollmentApproved:true}});
  await f.document.getElementById('has-login-form').onsubmit({preventDefault(){}});
  assert.equal(Boolean(f.document.getElementById('choose-authenticator')),false);
  assert.equal(Boolean(f.document.getElementById('authenticator-panel')),false);
  assert.equal(f.document.getElementById('passkey-title').textContent,'Create your passkey');
});


test('an enrolled phone with a remembered passkey verifies instead of registering again',async()=>{
 const f=await loginFixture({ok:true,body:{enrolled:true,verified:false,passwordEnrollmentAllowed:true,credentialIds:['phone']}},['phone'],{userAgent:'iPhone'});
 await f.document.getElementById('has-login-form').onsubmit({preventDefault(){}});
 assert.equal(f.document.getElementById('passkey-panel').hidden,false);
 assert.equal(f.document.getElementById('passkey-title').textContent,'Verify your passkey');
 assert.equal(f.requests.some(r=>r.url.includes('/register/')),false);
});

test('duplicate registration changes the next action to verifying the existing passkey',async()=>{
 const f=await loginFixture(url=>({ok:true,json:async()=>url==='/auth-api/status'?{enrolled:true,verified:false,credentialIds:['phone']} : url.endsWith('/options')?{options:{},requestId:'test'}:{}}),[],{search:'?security=passkeys',startRegistration:async()=>{throw Object.assign(Error('Already registered'),{name:'InvalidStateError'});}});
 // Security-management button also handles devices whose local passkey hint was lost.
 await f.document.getElementById('has-login-form').onsubmit({preventDefault(){}});
 await f.document.getElementById('add-passkey').onclick();
 assert.equal(f.document.getElementById('passkey-title').textContent,'Verify your passkey');
 assert.equal(f.document.getElementById('passkey-action').disabled,false);
 assert.match(f.document.getElementById('has-login-status').textContent,/already saved/);
});

test('cancelled verification can be retried even when the button was disabled before the screen changed',async()=>{
 const f=await loginFixture(url=>({ok:url!=='/auth-api/register/options',json:async()=>url==='/auth-api/status'?{enrolled:false,verified:false,enrollmentApproved:false}:url==='/auth-api/register/options'?{code:'PASSKEY_REAUTH_REQUIRED',error:'Verify again'}:{}}));
 await f.document.getElementById('has-login-form').onsubmit({preventDefault(){}});
 assert.equal(f.document.getElementById('passkey-action').disabled,true);
 await f.document.getElementById('add-passkey').onclick();
 assert.equal(f.document.getElementById('passkey-title').textContent,'Verify your passkey');
 assert.equal(f.document.getElementById('passkey-action').disabled,false);
});
