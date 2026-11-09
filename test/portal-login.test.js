import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

async function loginFixture(result = { ok: true, body: { authenticated: true } }) {
  const { window, document } = parseHTML(fs.readFileSync('migration-runtime/has/public/has-login.html', 'utf8'));
  const requests = [], destinations = [];
  let authChanged;
  const user = { getIdToken: async () => 'identity-token' };
  const context = {
    window, document, URLSearchParams,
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
        : { ok: result.ok, json: async () => result.body };
    },
  };
  const source = fs.readFileSync('src/portal-login.js', 'utf8').replace(/^import .*;\r?\n/gm, '');
  await vm.runInNewContext(`(async () => {${source}\n})()`, context);
  return { document, requests, destinations, user, authChanged };
}

test('password sign-in checks the server and enters the workspace without a second step', async () => {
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
