import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

async function loginFixture(result = { ok: true, body: { verified: true } }) {
  const { window, document } = parseHTML(fs.readFileSync('migration-runtime/has/public/has-login.html', 'utf8'));
  const requests = [], destinations = [];
  let authChanged;
  const user = { getIdToken: async () => 'identity-token' };
  const context = {
    window, document, URLSearchParams, browserSupportsWebAuthn: () => true, startRegistration: async () => ({}), startAuthentication: async () => ({}),
    location: { search: '?next=%2Fhas-report', replace: value => destinations.push(value) },
    initializeApp: () => ({}), getAuth: () => ({}),
    setPersistence: async () => {}, browserSessionPersistence: 'session',
    onAuthStateChanged: (_, callback) => { authChanged = callback; },
    signInWithEmailAndPassword: async () => ({ user }),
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
  const f = await loginFixture({ ok: true, body: { enrolled: true, authenticator: true, verified: false } });
  await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  assert.deepEqual(f.destinations, []);
  const chooser = f.document.getElementById('factor-chooser');
  assert.equal(chooser.hidden, false);
  assert.equal(chooser.querySelector('h3').textContent, 'Choose a way to verify');
  assert.deepEqual([...f.document.querySelectorAll('#factor-methods button')].map(button => button.textContent), ['Passkey / Face ID / Windows Hello', 'Microsoft Authenticator 6-digit code']);
  assert.equal(f.document.querySelector('[data-factor="email"]'), null);
  assert.equal(f.document.getElementById('passkey-panel').hidden, true);
  f.document.getElementById('choose-passkey').onclick();
  assert.equal(f.document.getElementById('passkey-panel').hidden, false);
  assert.equal(f.document.getElementById('passkey-action').textContent, 'Continue with passkey');
  assert.equal(f.document.getElementById('use-recovery').hidden, false);
});

test('first enrollment requires saving recovery codes before the login UI continues', async () => {
  const calls = [];
  const f = await loginFixture(url => {
    calls.push(url);
    const body = url === '/auth-api/status' ? { enrolled: false, verified: false }
      : url === '/auth-api/register/options' ? { options: {}, requestId: 'request' }
      : { recoveryCodes: ['1111-2222-test-recovery-code'] };
    return { ok: true, json: async () => body };
  });
  await f.document.getElementById('has-login-form').onsubmit({ preventDefault() {} });
  f.document.getElementById('choose-passkey').onclick();
  assert.equal(f.document.getElementById('passkey-action').textContent, 'Create a passkey');
  await f.document.getElementById('passkey-action').onclick();
  assert.deepEqual(f.destinations, []);
  assert.equal(f.document.getElementById('recovery-codes-panel').hidden, false);
  assert.equal(f.document.getElementById('codes-continue').disabled, true);
  assert.equal(f.document.getElementById('recovery-codes').textContent, '1111-2222-test-recovery-code');
  assert.deepEqual(calls, ['/auth-api/status', '/auth-api/register/options', '/auth-api/register/verify']);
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
