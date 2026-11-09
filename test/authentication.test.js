import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthenticator } from '../server/authentication.js';

test('verified password identities can access APIs without an authenticator cookie', async () => {
  const user = { uid: 'employee', emailVerified: true };
  const authenticate = createAuthenticator(async req => {
    assert.equal(req.headers.authorization, 'Bearer valid-identity');
    assert.equal(req.headers.cookie, undefined);
    return user;
  });
  assert.equal(await authenticate({ headers: { authorization: 'Bearer valid-identity' } }), user);
});

test('primary identity failures and unverified email still prevent API access', async () => {
  for (const reason of ['Sign in required', 'Token revoked', 'Account disabled', 'Email and password sign-in required']) {
    const authenticate = createAuthenticator(async () => { throw new Error(reason); });
    await assert.rejects(authenticate({}), { message: reason });
  }
  const authenticate = createAuthenticator(async () => ({ uid: 'employee', emailVerified: false }));
  await assert.rejects(authenticate({}), { status: 403, code: 'EMAIL_VERIFICATION_REQUIRED' });
});
