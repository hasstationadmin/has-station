import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPasskeyStore } from '../server/passkey-store.js';
import { decodeBase32, hotp, matchingStep } from '../server/totp.js';

const user = { uid: 'employee-1', email: 'staff@example.com', authTime: 1_700_000_000 };
let now = 1_700_000_000_000;

test('SHA-1 HOTP matches the published test vector', () => {
  assert.equal(hotp(Buffer.from('12345678901234567890'), 0), '755224');
  assert.equal(fs.existsSync('server/email-otp-mail.js'), false);
  assert.doesNotMatch(fs.readFileSync('server/passkey-routes.js', 'utf8'), /email-otp|emailOtp|EMAIL_OTP/);
  assert.doesNotMatch(fs.readFileSync('src/portal-login.js', 'utf8'), /email-otp|emailOtp|EMAIL_OTP|sendEmailOtp/);
  assert.doesNotMatch(fs.readFileSync('.env.example', 'utf8'), /EMAIL_OTP|HAS_EMAIL_OTP/);
});

test('starting authenticator enrollment twice keeps the pending secret until a code verifies it', async () => {
  const store = createPasskeyStore({ filename: ':memory:', origin: 'https://has-station.com', now: () => now });
  const currentUser = () => ({ ...user, authTime: Math.floor(now / 1000) });
  const codeFor = (secret, at = now) => hotp(decodeBase32(secret), Math.floor(at / 1000 / 30));
  try {
    const first = await store.beginTotp(currentUser());
    const second = await store.beginTotp(currentUser());
    assert.equal(second.secret, first.secret);
    const secret = first.secret.replaceAll(' ', '');
    const confirmed = store.confirmTotp(currentUser(), codeFor(secret));
    assert.equal(store.validSession(currentUser(), confirmed.token), true);
    now += 30000;
    const stillActive = store.verifyTotp(currentUser(), codeFor(secret));
    assert.equal(store.validSession(currentUser(), stillActive.token), true);
    const replacement = await store.beginTotp(currentUser(), stillActive.token);
    const again = await store.beginTotp(currentUser(), stillActive.token);
    assert.equal(again.secret, replacement.secret);
    assert.notEqual(replacement.secret, first.secret);
    const pending = replacement.secret.replaceAll(' ', '');
    now += 30000;
    const activeSession = store.verifyTotp(currentUser(), codeFor(secret));
    assert.equal(activeSession.token.length > 10, true);
    assert.throws(() => store.verifyTotp(currentUser(), codeFor(pending)), error => error.code === 'TOTP_WRONG');
    await assert.rejects(store.beginTotp(currentUser()), error => error.code === 'PASSKEY_REQUIRED');
    store.confirmTotp(currentUser(), codeFor(pending), activeSession.token);
    now += 30000;
    assert.throws(() => store.verifyTotp(currentUser(), codeFor(secret)), error => error.code === 'TOTP_WRONG');
    const fresh = store.verifyTotp(currentUser(), codeFor(pending));
    assert.equal(store.validSession(currentUser(), fresh.token), true);
    for (let attempt = 0; attempt < 5; attempt += 1) assert.throws(() => store.verifyTotp(currentUser(), '000000'), error => error.code === 'TOTP_WRONG');
    assert.throws(() => store.verifyTotp(currentUser(), '000000'), error => /Too many attempts/.test(error.message));
    now += 300001;
    assert.equal(store.verifyTotp(currentUser(), codeFor(pending)).token.length > 10, true);
  } finally { store.close(); }
});
