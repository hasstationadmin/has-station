import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { createPasskeyStore } from '../server/passkey-store.js';
import { decodeBase32, generateSecret, hotp } from '../server/totp.js';

function seal(uid, secret, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(uid));
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function fixture(key) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'has-mfa-'));
  const legacy = new Database(path.join(dir, 'authentication.db'));
  legacy.exec(`CREATE TABLE mfa_enrollments(uid TEXT PRIMARY KEY,secret TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 0,expires INTEGER NOT NULL,last_counter INTEGER NOT NULL DEFAULT -1);
    CREATE TABLE mfa_audit(id INTEGER PRIMARY KEY,uid TEXT NOT NULL,action TEXT NOT NULL,at INTEGER NOT NULL);`);
  return { dir, legacy, passkeys: path.join(dir, 'passkeys.db'), key };
}

test('an enabled authenticator imports as active and verifies with the same 30-second code', () => {
  const key = crypto.randomBytes(32);
  const previous = process.env.MFA_ENCRYPTION_KEY;
  process.env.MFA_ENCRYPTION_KEY = key.toString('base64');
  const now = 1_700_000_100_000;
  const step = Math.floor(now / 1000 / 30);
  const activeSecret = generateSecret();
  const usedSecret = generateSecret();
  const { dir, legacy, passkeys } = fixture(key);
  legacy.prepare('INSERT INTO mfa_enrollments VALUES(?,?,?,?,?)').run('owner', seal('owner', activeSecret, key), 1, 0, step - 1);
  legacy.prepare('INSERT INTO mfa_enrollments VALUES(?,?,?,?,?)').run('used', seal('used', usedSecret, key), 1, 0, step);
  legacy.prepare('INSERT INTO mfa_enrollments VALUES(?,?,?,?,?)').run('pending-a', seal('pending-a', generateSecret(), key), 0, now + 60000, -1);
  legacy.prepare('INSERT INTO mfa_enrollments VALUES(?,?,?,?,?)').run('pending-b', seal('pending-b', generateSecret(), key), 0, now + 60000, -1);
  legacy.prepare('INSERT INTO mfa_audit(uid,action,at) VALUES(?,?,?)').run('owner', 'verified', now);
  legacy.close();
  const raw = new Database(passkeys);
  raw.exec('CREATE TABLE passkey_totp(uid TEXT PRIMARY KEY,secret TEXT NOT NULL,created INTEGER NOT NULL,confirmed INTEGER NOT NULL)');
  raw.close();
  const store = createPasskeyStore({ filename: passkeys, origin: 'https://has-station.com', now: () => now });
  const owner = { uid: 'owner', email: 'owner@example.com', authTime: Math.floor(now / 1000) };
  try {
    assert.equal(store.status(owner, '').authenticator, true);
    assert.equal(store.status({ ...owner, uid: 'pending-a' }, '').authenticator, false);
    assert.equal(store.db.prepare('SELECT confirmed,last_counter FROM passkey_totp WHERE uid=?').get('owner').confirmed, 1);
    const verified = store.verifyTotp(owner, hotp(decodeBase32(activeSecret), step));
    assert.equal(store.validSession(owner, verified.token), false, 'an Authenticator-only setup session must add a passkey before using the portal');
    assert.throws(() => store.verifyTotp(owner, hotp(decodeBase32(activeSecret), step)), error => error.code === 'TOTP_REPLAY');
    assert.throws(() => store.verifyTotp({ ...owner, uid: 'used' }, hotp(decodeBase32(usedSecret), step)), error => error.code === 'TOTP_REPLAY');
    store.close();
    const again = createPasskeyStore({ filename: passkeys, origin: 'https://has-station.com', now: () => now });
    assert.equal(again.db.prepare('SELECT count(*) AS n FROM passkey_totp WHERE confirmed=1').get().n, 2);
    again.close();
    const still = new Database(path.join(dir, 'authentication.db'), { readonly: true });
    assert.equal(still.prepare('SELECT count(*) AS n FROM mfa_enrollments').get().n, 4);
    assert.equal(still.prepare('SELECT enabled FROM mfa_enrollments WHERE uid=?').get('pending-a').enabled, 0);
    still.close();
  } finally {
    if (previous === undefined) delete process.env.MFA_ENCRYPTION_KEY;
    else process.env.MFA_ENCRYPTION_KEY = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('an authenticator secret that cannot be opened is skipped by count only', () => {
  const previous = process.env.MFA_ENCRYPTION_KEY;
  process.env.MFA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
  const key = crypto.randomBytes(32);
  const { dir, legacy, passkeys } = fixture(key);
  legacy.prepare('INSERT INTO mfa_enrollments VALUES(?,?,?,?,?)').run('owner', seal('owner', generateSecret(), key), 1, 0, -1);
  legacy.prepare('INSERT INTO mfa_enrollments VALUES(?,?,?,?,?)').run('pending-a', seal('pending-a', generateSecret(), key), 0, 1, -1);
  legacy.close();
  const warnings = [];
  const original = console.warn;
  console.warn = message => warnings.push(String(message));
  try {
    const store = createPasskeyStore({ filename: passkeys, origin: 'https://has-station.com', now: () => 1_700_000_100_000 });
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM passkey_totp').get().n, 0);
    assert.match(warnings.join('\n'), /skipped 1 enrollment/);
    assert.equal(warnings.some(message => /[A-Z2-7]{16,}/.test(message)), false);
    store.close();
  } finally {
    console.warn = original;
    if (previous === undefined) delete process.env.MFA_ENCRYPTION_KEY;
    else process.env.MFA_ENCRYPTION_KEY = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('password sign-in can start authenticator setup only when no passkey is enrolled', async () => {
  const now = 1_700_000_100_000;
  const store = createPasskeyStore({ filename: ':memory:', origin: 'https://has-station.com', now: () => now });
  const person = { uid: 'employee-2', email: 'staff@example.com', authTime: Math.floor(now / 1000) };
  try {
    const open = await store.beginTotp(person);
    assert.equal(open.enrolling, true);
    store.db.prepare('DELETE FROM passkey_totp_pending WHERE uid=?').run(person.uid);
    store.db.prepare('INSERT INTO passkey_credentials(id,uid,public_key,counter,transports,name,created) VALUES(?,?,?,?,?,?,?)').run('cred', person.uid, Buffer.from('pk'), 0, '[]', 'Phone', now);
    await assert.rejects(store.beginTotp(person), error => error.code === 'PASSKEY_REQUIRED');
    const token = crypto.randomBytes(32).toString('base64url');
    store.db.prepare('INSERT INTO passkey_sessions(id,uid,auth_time,kind,created,expires) VALUES(?,?,?,?,?,?)').run(crypto.createHash('sha256').update(token).digest('hex'), person.uid, person.authTime, 'full', now, now + 600000);
    assert.equal((await store.beginTotp(person, token)).enrolling, true);
    assert.throws(() => store.confirmTotp(person, '000000'), error => error.code === 'PASSKEY_REQUIRED');
  } finally { store.close(); }
});
