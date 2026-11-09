import test from 'node:test';
import assert from 'node:assert/strict';
import { createPasskeyStore } from '../server/passkey-store.js';

const user = { uid: 'employee-1', email: 'staff@example.com', authTime: 1_700_000_000 };
let now = 1_700_000_000_000;

test('email codes are hashed, single-use, and rate limited after a password sign-in', async () => {
  const sent = [];
  const store = createPasskeyStore({
    filename: ':memory:', origin: 'https://has-station.com', now: () => now,
    sendMail: async message => { sent.push(message); },
  });
  try {
    assert.equal(store.status(user, '').email, true);
    assert.equal(store.status({ ...user, email: '' }, '').email, false);
    const first = await store.sendEmailOtp(user);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, user.email);
    assert.match(sent[0].code, /^\d{6}$/);
    assert.equal(first.hint, 's***@example.com');
    assert.equal(store.db.prepare('SELECT code_hash FROM passkey_email_otp WHERE uid=?').get(user.uid).code_hash.includes(sent[0].code), false);
    const verified = store.verifyEmailOtp(user, sent[0].code);
    assert.equal(store.validSession(user, verified.token), true);
    assert.throws(() => store.verifyEmailOtp(user, sent[0].code), error => error.code === 'EMAIL_OTP_WRONG');
    await assert.rejects(store.sendEmailOtp(user), error => error.code === 'EMAIL_OTP_COOLDOWN');
    now += 61000;
    await store.sendEmailOtp(user);
    const latest = sent.at(-1).code;
    now += 600001;
    assert.throws(() => store.verifyEmailOtp({ ...user, authTime: Math.floor(now / 1000) }, latest), error => error.code === 'EMAIL_OTP_EXPIRED');
    await assert.rejects(store.sendEmailOtp({ ...user, authTime: 1 }), error => error.code === 'REAUTH_REQUIRED');
  } finally { store.close(); }
});
