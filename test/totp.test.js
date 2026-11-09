import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPasskeyStore } from '../server/passkey-store.js';
import { decodeBase32, hotp, matchingStep } from '../server/totp.js';

const user = { uid: 'employee-1', email: 'staff@example.com', authTime: 1_700_000_000 };
const now = 1_700_000_000_000;

test('SHA-1 HOTP matches the published test vector', () => {
  assert.equal(hotp(Buffer.from('12345678901234567890'), 0), '755224');
});

test('Microsoft Authenticator enrollment accepts one code and rejects email OTP routes', async () => {
  const store = createPasskeyStore({ filename: ':memory:', origin: 'https://has-station.com', now: () => now });
  const routes = fs.readFileSync('server/passkey-routes.js', 'utf8');
  const login = fs.readFileSync('src/portal-login.js', 'utf8');
  assert.doesNotMatch(routes, /email-otp|emailOtp|EMAIL_OTP|\/otp\/email/i);
  assert.doesNotMatch(login, /email-otp|emailOtp|EMAIL_OTP|sendEmailOtp/i);
  assert.doesNotMatch(fs.readFileSync('.env.example', 'utf8'), /OTP/i);
  try {
    const setup = await store.beginTotp(user);
    const secret = setup.secret.replaceAll(' ', '');
    const code = hotp(decodeBase32(secret), Math.floor(now / 1000 / 30));
    assert.equal(matchingStep(secret, code, now), Math.floor(now / 1000 / 30));
    const confirmed = store.confirmTotp(user, code);
    assert.equal(store.validSession({ ...user }, confirmed.token), true);
    assert.equal(store.status(user, confirmed.token).authenticator, true);
    assert.throws(() => store.verifyTotp(user, code), error => error.code === 'TOTP_REPLAY');
    assert.throws(() => store.verifyTotp(user, '000000'), error => /not accepted/.test(error.message));
    await assert.rejects(store.beginTotp(user), error => /already set up/.test(error.message));
  } finally { store.close(); }
});
