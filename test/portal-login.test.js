import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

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
    navigator: { userAgent: overrides.userAgent || 'Desktop browser' },
    setTimeout, window, document, localStorage, sessionStorage, URLSearchParams, browserSupportsWebAuthn: () => true, startRegistration: overrides.startRegistration || (async () => ({})), startAuthentication: overrides.startAuthentication || (async () => ({})),
    location: { search: '?next=%2Fhas-report', replace: value => destinations.push(value) },
    initializeApp: () => ({}), getAuth: () => ({}),
    setPersistence: async () => {}, browserSessionPersistence: 'session',
    onAuthStateChanged: (_, callback) => { authChanged = callback; },
    signInWithEmailAndPassword: async () => ({ user }),
    signInWithCustomToken: async (_, token) => { assert.equal(token, 'passkey-custom-token'); return { user }; },
    sendEmailVerification: async () => {}, sendPasswordResetEmail: async () => {},
    fetch: async (url, options) => {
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

test('removed mobile passkey gives a visible rebind path and requires password plus Authenticator before enrollment', async () => {
  const f = await loginFixture(url => {
    if (url === '/auth-api/login/options') return { ok: true, json: async () => ({ options: { challenge: 'challenge' }, requestId: 'request' }) };
    if (url === '/auth-api/login/verify') return { ok: false, json: async () => ({ code: 'PASSKEY_NOT_REGISTERED', error: 'This passkey is no longer linked.' }) };
    const body = url === '/auth-api/status' ? { verified: false, enrolled: true, authenticator: true, credentialIds: ['other-device'] }
      : url === '/auth-api/register/options' ? { options: {}, requestId: 'registration' }
      : url === '/auth-api/register/verify' ? { credentialId: 'replacement-device' } : {};
    return { ok: true, json: async () => body };
  }, ['other-device'], { userAgent: 'iPhone', startAuthentication: async () => ({ id: 'deleted-device' }) });
  await f.document.getElementById('mobile-passkey-signin').onclick();
  assert.equal(f.document.getElementById('mobile-passkey-recovery').hidden, false);
  assert.match(f.document.getElementById('mobile-passkey-recovery').textContent, /removed from HAS-Station/);
  assert.equal(f.document.getElementById('mobile-passkey-signin').disabled, false);
  assert.equal(f.document.getElementById('has-signin').disabled, false);
  assert.equal(f.requests.some(r => r.url === '/auth-api/register/options'), false);
  assert.equal(f.requests.some(r => r.url === '/auth-api/status'), false);
  assert.deepEqual(f.destinations, []);
  f.document.getElementById('mobile-passkey-rebind').onclick();
  assert.equal(f.document.getElementById('mobile-passkey-signin').hidden, true);
  await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  assert.equal(f.document.getElementById('authenticator-panel').hidden, false);
  assert.equal(f.document.getElementById('authenticator-form').dataset.mode, 'verify');
  assert.equal(f.requests.some(r => r.url === '/auth-api/register/options'), false);
  f.document.getElementById('authenticator-code').value = '123456';
  f.document.getElementById('authenticator-form').onsubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.document.getElementById('device-passkey-panel').hidden, false);
  assert.equal(f.document.getElementById('save-device-passkey').textContent, 'Bind Face ID again');
  await f.document.getElementById('save-device-passkey').onclick();
  assert.equal(f.document.getElementById('mobile-passkey-recovery').hidden, true);
  assert.equal(f.requests.some(r => r.url === '/auth-api/totp/verify'), true);
  assert.equal(f.requests.some(r => r.url === '/auth-api/register/verify'), true);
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
    assert.equal(f.document.getElementById('has-login-status').textContent, 'Sign-in blocked');
  }
});

test('existing Firebase sessions also enter through the server identity check', async () => {
  const f = await loginFixture();
  f.authChanged(f.user);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.destinations, ['/has-report']);
});

test('a password identity without a verified second step chooses passkey or Microsoft Authenticator', async () => {
  const f = await loginFixture({ ok: true, body: { enrolled: true, authenticator: true, credentialIds: ['test-credential'], verified: false } }, ['test-credential']);
  await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  assert.deepEqual(f.destinations, []);
  const chooser = f.document.getElementById('factor-chooser');
  assert.equal(chooser.hidden, false);
  assert.equal(chooser.querySelector('h3').textContent, 'Choose a way to verify');
  assert.deepEqual([...f.document.querySelectorAll('#factor-methods strong')].map(item => item.textContent), ['Passkey / Face ID / Windows Hello', 'Microsoft Authenticator']);
  assert.deepEqual([...f.document.querySelectorAll('#factor-methods small')].map(item => item.textContent), ['Face ID, fingerprint, Windows Hello, or a security key', 'Enter the 6-digit code from the app']);
  assert.equal(f.document.getElementById('factor-chooser-back').className, 'login-link');
  assert.equal(f.document.querySelector('[data-factor="email"]'), null);
  assert.equal(f.document.getElementById('choose-authenticator-setup'), null);
  assert.equal(f.document.getElementById('passkey-panel').hidden, true);
  f.document.getElementById('choose-passkey').onclick();
  assert.equal(f.document.getElementById('passkey-panel').hidden, false);
  assert.equal(f.document.getElementById('passkey-action').textContent, 'Continue with passkey');
  assert.equal(f.document.getElementById('use-recovery').hidden, false);
});

test('Passkey choice tries a client-device credential before falling back to Authenticator', async () => {
  let authenticationOptions;
  const f = await loginFixture(url => ({ ok: true, json: async () => url === '/auth-api/status'
    ? { enrolled: true, authenticator: true, credentialIds: ['registered-on-computer'], verified: false }
    : url === '/auth-api/authenticate/options' ? { options: { challenge: 'challenge', allowCredentials: [] }, requestId: 'request' } : {} }), [], {
    startAuthentication: async ({ optionsJSON }) => { authenticationOptions = optionsJSON; const error = new Error('No device passkey'); error.name = 'NotAllowedError'; throw error; },
  });
  await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  await f.document.getElementById('choose-passkey').onclick();
  assert.equal(f.document.getElementById('authenticator-panel').hidden, false);
  assert.equal(f.document.getElementById('authenticator-form').dataset.mode, 'verify');
  assert.equal(authenticationOptions.hints.join(','), 'client-device');
  assert.equal(f.requests.some(request => request.url === '/auth-api/authenticate/options'), true);
});

test('skipping the optional new-device passkey prompt completes Authenticator sign-in', async () => {
  const f = await loginFixture(url => ({ ok: true, json: async () => url === '/auth-api/status'
    ? { enrolled: true, authenticator: true, credentialIds: ['registered-on-computer'], verified: false }
    : url === '/auth-api/register/options' ? { options: {}, requestId: 'register-request' } : {} }), [], {
    startRegistration: async () => { const error = new Error('Canceled'); error.name = 'NotAllowedError'; throw error; },
  });
  await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  await f.document.getElementById('choose-passkey').onclick();
  const form = f.document.getElementById('authenticator-form');
  form.dataset.mode = 'verify';
  f.document.getElementById('authenticator-code').value = '123456';
  await form.onsubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.document.getElementById('device-passkey-panel').hidden, false);
  f.document.getElementById('skip-device-passkey').onclick();
  assert.deepEqual(f.destinations, ['/has-report']);
  assert.equal(f.requests.some(request => request.url === '/auth-api/totp/verify'), true);
  assert.equal(f.requests.some(request => request.url === '/auth-api/register/options'), false);
});

test('first enrollment requires saving recovery codes before the login UI continues', async () => {
  const calls = [];
  const f = await loginFixture(url => {
    calls.push(url);
    const body = url === '/auth-api/status' ? { enrolled: false, authenticator: false, verified: false }
      : url === '/auth-api/totp/enroll' ? { enrolling: true, secret: 'TEST SECRET', qr: '' }
      : url === '/auth-api/register/options' ? { options: {}, requestId: 'request' }
      : url === '/auth-api/register/verify' ? { recoveryCodes: ['1111-2222-test-recovery-code'], credentialId: 'first-device' } : {};
    return { ok: true, json: async () => body };
  });
  await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  assert.equal(f.document.getElementById('choose-passkey'), null);
  assert.ok(f.document.getElementById('choose-authenticator-setup'));
  f.document.getElementById('choose-authenticator-setup').onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.document.getElementById('authenticator-form').dataset.mode, 'confirm');
  f.document.getElementById('authenticator-code').value = '123456';
  f.document.getElementById('authenticator-form').onsubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.document.getElementById('device-passkey-panel').hidden, false);
  await f.document.getElementById('save-device-passkey').onclick();
  assert.deepEqual(f.destinations, []);
  assert.equal(f.document.getElementById('recovery-codes-panel').hidden, false);
  assert.equal(f.document.getElementById('codes-continue').disabled, true);
  assert.equal(f.document.getElementById('recovery-codes').textContent, '1111-2222-test-recovery-code');
  assert.deepEqual(calls, ['/auth-api/status', '/auth-api/totp/enroll', '/auth-api/totp/confirm', '/auth-api/register/options', '/auth-api/register/verify']);
  f.document.getElementById('codes-saved').checked = true;
  f.document.getElementById('codes-saved').onchange();
  f.document.getElementById('codes-continue').onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.destinations, ['/has-report']);
});

test('first-time Authenticator setup still completes login when the optional passkey is skipped', async () => {
  const f = await loginFixture(url => ({ ok: true, json: async () => {
    if (url === '/auth-api/status') return { enrolled: false, authenticator: false, verified: false };
    if (url === '/auth-api/totp/enroll') return { enrolling: true, secret: 'TEST SECRET', qr: '' };
    if (url === '/auth-api/register/options') return { options: {}, requestId: 'optional-passkey' };
    return {};
  } }), [], { startRegistration: async () => { const error = new Error('Canceled'); error.name = 'NotAllowedError'; throw error; } });
  await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  f.document.getElementById('choose-authenticator-setup').onclick();
  await new Promise(resolve => setImmediate(resolve));
  f.document.getElementById('authenticator-code').value = '123456';
  f.document.getElementById('authenticator-form').onsubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.document.getElementById('device-passkey-panel').hidden, false);
  f.document.getElementById('skip-device-passkey').onclick();
  assert.deepEqual(f.destinations, ['/has-report']);
  assert.equal(f.requests.some(request => request.url === '/auth-api/totp/confirm'), true);
  assert.equal(f.requests.some(request => request.url === '/auth-api/register/options'), false);
});

test('authenticator setup is offered after password only when no passkey exists', async () => {
  const calls = [];
  const noPasskey = await loginFixture(url => {
    calls.push(url);
    return { ok: true, json: async () => url === '/auth-api/status' ? { enrolled: false, authenticator: false, verified: false } : { enrolling: true, secret: 'TEST SECRET', qr: '' } };
  });
  await noPasskey.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  assert.equal(noPasskey.document.getElementById('choose-authenticator-setup').querySelector('strong').textContent, 'Set up Microsoft Authenticator');
  noPasskey.document.getElementById('choose-authenticator-setup').onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.at(-1), '/auth-api/totp/enroll');
  assert.equal(noPasskey.document.getElementById('authenticator-panel').hidden, false);

  const withPasskey = await loginFixture(url => ({ ok: true, json: async () => url === '/auth-api/status' ? { enrolled: true, authenticator: false, verified: false } : { enrolling: true } }));
  await withPasskey.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  withPasskey.document.getElementById('choose-authenticator-setup').onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(withPasskey.document.getElementById('passkey-panel').hidden, false);
  assert.match(withPasskey.document.getElementById('passkey-description').textContent, /Verify your passkey first/);
  assert.equal(withPasskey.requests.some(request => request.url === '/auth-api/totp/enroll'), false);
});

test('recovery code acceptance prompts for a replacement passkey instead of entering', async () => {
  const f = await loginFixture(url => ({ ok: true, json: async () => url === '/auth-api/status' ? { enrolled: true, verified: false } : { recovery: true } }));
  await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  f.document.getElementById('recovery-code').value = 'test-code';
  f.document.getElementById('recovery-form').onsubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.destinations, []);
  assert.equal(f.document.getElementById('passkey-action').textContent, 'Create a passkey');
  assert.match(f.document.getElementById('passkey-description').textContent, /replacement/);
  assert.equal(f.document.getElementById('recovery-code').value, '');
});
