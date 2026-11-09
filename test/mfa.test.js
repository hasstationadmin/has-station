import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as OTPAuth from 'otpauth';
import { createMfaStore } from '../server/mfa-store.js';

function fixture() {
  let time = 1794180000000;
  const store = createMfaStore({ filename: ':memory:', encryptionKey: crypto.randomBytes(32).toString('base64'), now: () => time });
  const user = { uid: 'employee-uid', email: 'employee@example.com', emailVerified: true, authTime: time / 1000 };
  const code = secret => new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret), digits: 6, period: 30, algorithm: 'SHA1' }).generate({ timestamp: time });
  return { store, user, code, advance: ms => { time += ms; } };
}
test('enrollment requires recent primary authentication and verified email', () => {
  const f = fixture();
  assert.throws(() => f.store.begin({ ...f.user, emailVerified: false }), error => error.code === 'EMAIL_VERIFICATION_REQUIRED');
  assert.throws(() => f.store.begin({ ...f.user, authTime: f.user.authTime - 301 }), error => error.code === 'REAUTH_REQUIRED');
  f.store.close();
});
test('enrollment secrets are encrypted and no session exists before a correct code', () => {
  const f = fixture(), setup = f.store.begin(f.user);
  const row = f.store.db.prepare('SELECT secret FROM mfa_enrollments').get();
  assert.ok(!row.secret.includes(setup.secret));
  assert.equal(f.store.validSession(f.user, 'fake'), false);
  assert.throws(() => f.store.complete(f.user, 'bad', true));
  const enrolled = f.store.complete(f.user, f.code(setup.secret), true);
  assert.equal(enrolled.recoveryCodes.length, 8);
  assert.equal(f.store.validSession(f.user, enrolled.token), true);
  assert.equal(f.store.validSession({ ...f.user, uid: 'another-user' }, enrolled.token), false);
  assert.equal(f.store.validSession({ ...f.user, authTime: f.user.authTime + 1 }, enrolled.token), false);
  f.store.close();
});
test('a TOTP cannot be replayed and recovery codes work only once', () => {
  const f = fixture(), setup = f.store.begin(f.user);
  const enrolled = f.store.complete(f.user, f.code(setup.secret), true);
  assert.throws(() => f.store.complete(f.user, f.code(setup.secret)), error => error.code === 'INVALID_CODE');
  const login = f.store.complete(f.user, enrolled.recoveryCodes[0]);
  assert.equal(login.usedRecovery, true);
  assert.throws(() => f.store.complete(f.user, enrolled.recoveryCodes[0]), error => error.code === 'INVALID_CODE');
  f.store.logout(login.token);
  assert.equal(f.store.validSession(f.user, login.token), false);
  f.advance(30000);
  assert.equal(f.store.complete(f.user, f.code(setup.secret)).usedRecovery, false);
  f.store.close();
});
test('five failed codes lock the account even if enrollment is restarted', () => {
  const f = fixture(); f.store.begin(f.user);
  for (let i = 0; i < 5; i++) assert.throws(() => f.store.complete(f.user, 'bad', true));
  assert.throws(() => f.store.begin(f.user), error => error.code === 'MFA_RATE_LIMIT');
  f.advance(301000); f.user.authTime += 301;
  assert.doesNotThrow(() => f.store.begin(f.user));
  f.store.close();
});
test('pending enrollment and authenticated sessions expire', () => {
  const f = fixture(), setup = f.store.begin(f.user);
  f.advance(601000); f.user.authTime += 601;
  assert.throws(() => f.store.complete(f.user, f.code(setup.secret), true));
  const next = f.store.begin(f.user), enrolled = f.store.complete(f.user, f.code(next.secret), true);
  f.advance(8 * 3600000 + 1);
  assert.equal(f.store.validSession(f.user, enrolled.token), false);
  f.store.close();
});
