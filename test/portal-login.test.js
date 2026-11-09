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
  if (localIds !== undefined) local.set('has-device-passkeys:test-user', JSON.stringify(localIds));
  const localStorage = { getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, String(value)) };
  const user = { uid: 'test-user', getIdToken: async () => 'identity-token' };
  const context = {
    navigator: { userAgent: overrides.userAgent || 'Desktop browser' },
    window, document, localStorage, URLSearchParams, browserSupportsWebAuthn: () => true, startRegistration: overrides.startRegistration || (async () => ({})), startAuthentication: overrides.startAuthentication || (async () => ({})),
    location: { search: '?next=%2Fhas-report', replace: value => destinations.push(value) },
    initializeApp: () => ({}), getAuth: () => ({}),
    setPersistence: async () => {}, browserSessionPersistence: 'session',
    onAuthStateChanged: (_, callback) => { authChanged = callback; },
    signInWithEmailAndPassword: async () => ({ user }),
    signInWithCustomToken: async (_, token) => { assert.equal(token, 'passkey-custom-token'); return { user }; },
    sendEmailVerification: async () => {}, sendPasswordResetEmail: async () => {},
    fetch: async (url, options) => {
      requests.push({ url, options });
      return url === '/__/firebase/init.json'
        ? { ok: true, json: async () => ({}) }
        : typeof result === 'function' ? result(url) : { ok: result.ok, json: async () => result.body };
    },
  };
  const source = fs.readFileSync('src/portal-login.js', 'utf8').replace(/^import .*;\r?\n/gm, '');
  await vm.runInNewContext(`(async () => {${source}\n})()`, context);
  return { document, requests, destinations, user, authChanged };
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

test('desktop keeps its existing password login form', async () => {
  const f = await loginFixture();
  assert.equal(f.document.getElementById('mobile-passkey-signin'), null);
  assert.equal(f.document.getElementById('has-login-form').hidden, false);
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
