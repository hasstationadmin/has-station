import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import QRCode from 'qrcode';
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { classifyCode, decodeBase32, generateSecret, keyUri } from './totp.js';

export const reject = (message, status = 400, code = 'PASSKEY_ERROR') => { throw Object.assign(new Error(message), { status, code }); };

// The retired server/mfa-store.js sealed secrets as AES-256-GCM with MFA_ENCRYPTION_KEY:
// 12-byte IV, 16-byte auth tag, ciphertext, and the uid as additional data.
function legacyEncryptionKey() {
  const key = Buffer.from(String(process.env.MFA_ENCRYPTION_KEY || ''), 'base64');
  return key.length === 32 ? key : null;
}
function unsealLegacySecret(uid, value, key) {
  const data = Buffer.from(String(value || ''), 'base64');
  if (data.length < 29) throw new Error('sealed secret is incomplete');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  decipher.setAAD(Buffer.from(String(uid)));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
}
function importLegacyAuthenticators(db, filename, now, audit) {
  if (!filename || filename === ':memory:') return;
  const legacyPath = path.join(path.dirname(filename), 'authentication.db');
  if (!fs.existsSync(legacyPath)) return;
  let legacy;
  let skipped = 0;
  try {
    legacy = new Database(legacyPath, { readonly: true, fileMustExist: true });
    if (!legacy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mfa_enrollments'").get()) return;
    const rows = legacy.prepare('SELECT uid,secret,enabled,last_counter FROM mfa_enrollments WHERE enabled=1').all();
    const key = legacyEncryptionKey();
    for (const row of rows) {
      if (db.prepare('SELECT 1 FROM passkey_totp WHERE uid=?').get(row.uid)) continue;
      let secret = '';
      try {
        if (!key) throw new Error('missing key');
        secret = unsealLegacySecret(row.uid, row.secret, key);
        decodeBase32(secret);
      } catch {
        skipped += 1;
        continue;
      }
      const counter = Number.isInteger(row.last_counter) ? row.last_counter : -1;
      db.prepare('INSERT INTO passkey_totp(uid,secret,created,confirmed,last_counter) VALUES(?,?,?,1,?)').run(row.uid, secret, now(), counter);
      db.prepare('DELETE FROM passkey_totp_pending WHERE uid=? AND secret=?').run(row.uid, secret);
      audit(row.uid, 'totp_migrated');
    }
  } catch {
    console.warn('Authenticator migration could not read the previous database.');
  } finally {
    legacy?.close();
  }
  if (skipped) console.warn(`Authenticator migration skipped ${skipped} enrollment(s) because the secret could not be opened.`);
}
const hash = value => crypto.createHash('sha256').update(String(value)).digest('hex');
const random = () => crypto.randomBytes(32).toString('base64url');
export function createPasskeyStore({ filename, origin, now = Date.now }) {
  const rpID = new URL(origin).hostname;
  const db = new Database(filename);
  if (filename !== ':memory:') fs.chmodSync(filename, 0o600);
  db.pragma('journal_mode = WAL'); db.pragma('busy_timeout = 5000');
  db.exec(`
    CREATE TABLE IF NOT EXISTS passkey_accounts(uid TEXT PRIMARY KEY,epoch INTEGER NOT NULL,reset_after INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS passkey_credentials(id TEXT PRIMARY KEY,uid TEXT NOT NULL,public_key BLOB NOT NULL,counter INTEGER NOT NULL,transports TEXT NOT NULL,name TEXT NOT NULL,created INTEGER NOT NULL,last_used INTEGER);
    CREATE INDEX IF NOT EXISTS passkey_credentials_uid ON passkey_credentials(uid);
    CREATE TABLE IF NOT EXISTS passkey_challenges(id TEXT PRIMARY KEY,uid TEXT NOT NULL,auth_time INTEGER NOT NULL,flow TEXT NOT NULL,kind TEXT NOT NULL,challenge TEXT NOT NULL,expires INTEGER NOT NULL,epoch INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS passkey_sessions(id TEXT PRIMARY KEY,uid TEXT NOT NULL,auth_time INTEGER NOT NULL,kind TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS passkey_recovery(uid TEXT NOT NULL,hash TEXT NOT NULL,PRIMARY KEY(uid,hash));
    CREATE TABLE IF NOT EXISTS passkey_attempts(uid TEXT PRIMARY KEY,failures INTEGER NOT NULL,started INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS passkey_audit(id INTEGER PRIMARY KEY,uid TEXT NOT NULL,action TEXT NOT NULL,actor TEXT NOT NULL,at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS passkey_totp(uid TEXT PRIMARY KEY,secret TEXT NOT NULL,created INTEGER NOT NULL,confirmed INTEGER NOT NULL,last_counter INTEGER NOT NULL DEFAULT -1);
    CREATE TABLE IF NOT EXISTS passkey_totp_pending(uid TEXT PRIMARY KEY,secret TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS passkey_totp_replay(uid TEXT NOT NULL,step INTEGER NOT NULL,secret_hash TEXT NOT NULL DEFAULT '',expires INTEGER NOT NULL,PRIMARY KEY(uid,step,secret_hash));
  `);
  db.exec('DROP TABLE IF EXISTS passkey_email_otp; DROP TABLE IF EXISTS passkey_email_sends; DROP TABLE IF EXISTS passkey_email_attempts;');
  const audit = (uid, action, actor = uid) => db.prepare('INSERT INTO passkey_audit(uid,action,actor,at) VALUES(?,?,?,?)').run(uid, action, actor, now());
  const credentialColumns = db.prepare('PRAGMA table_info(passkey_credentials)').all();
  if (credentialColumns.length && !credentialColumns.some(column => column.name === 'last_used')) db.exec('ALTER TABLE passkey_credentials ADD COLUMN last_used INTEGER');
  const totpColumns = db.prepare('PRAGMA table_info(passkey_totp)').all();
  if (totpColumns.length && !totpColumns.some(column => column.name === 'confirmed')) db.exec('ALTER TABLE passkey_totp ADD COLUMN confirmed INTEGER NOT NULL DEFAULT 1');
  if (totpColumns.length && !totpColumns.some(column => column.name === 'last_counter')) db.exec('ALTER TABLE passkey_totp ADD COLUMN last_counter INTEGER NOT NULL DEFAULT -1');
  const replayColumns = db.prepare('PRAGMA table_info(passkey_totp_replay)').all();
  if (replayColumns.length && !replayColumns.some(column => column.name === 'secret_hash')) db.exec('DROP TABLE passkey_totp_replay');
  db.exec('CREATE TABLE IF NOT EXISTS passkey_totp_replay(uid TEXT NOT NULL,step INTEGER NOT NULL,secret_hash TEXT NOT NULL DEFAULT \'\',expires INTEGER NOT NULL,PRIMARY KEY(uid,step,secret_hash))');
  importLegacyAuthenticators(db, filename, now, audit);
  for (const row of db.prepare('SELECT uid,secret,created FROM passkey_totp WHERE confirmed=0').all()) {
    db.prepare('INSERT OR IGNORE INTO passkey_totp_pending VALUES(?,?,?)').run(row.uid, row.secret, row.created);
    db.prepare('DELETE FROM passkey_totp WHERE uid=? AND confirmed=0').run(row.uid);
  }
  const epoch = uid => db.prepare('SELECT epoch FROM passkey_accounts WHERE uid=?').get(uid)?.epoch || 0;
  const invalidatePending = uid => db.prepare('INSERT INTO passkey_accounts VALUES(?,1,0) ON CONFLICT(uid) DO UPDATE SET epoch=epoch+1').run(uid);
  const checkEpoch = (user, pending) => { if (pending.epoch !== epoch(user.uid)) reject('Security settings changed. Sign in again.', 401, 'REAUTH_REQUIRED'); };
  const credentials = uid => db.prepare('SELECT * FROM passkey_credentials WHERE uid=? ORDER BY created,id').all(uid);
  const resetAfter = uid => db.prepare('SELECT reset_after FROM passkey_accounts WHERE uid=?').get(uid)?.reset_after || 0;
  function fresh(user) {
    if (user.provider === 'passkey') reject('Enter your email and password before changing security settings.', 401, 'REAUTH_REQUIRED');
    if (!Number.isFinite(user.authTime) || user.authTime <= resetAfter(user.uid) || now()/1000-user.authTime > 300 || user.authTime > now()/1000+60) reject('Enter your email and password again to continue.', 401, 'REAUTH_REQUIRED');
  }
  function allowed(user) {
    const row = db.prepare('SELECT * FROM passkey_attempts WHERE uid=?').get(user.uid);
    if (row && row.started + 300000 > now() && row.failures >= 5) reject('Too many attempts. Wait five minutes before trying again.', 429, 'PASSKEY_RATE_LIMIT');
  }
  function failed(user, message = 'Verification failed. Try your passkey again or use a recovery code.', code = 'PASSKEY_ERROR') {
    db.prepare(`INSERT INTO passkey_attempts VALUES(?,1,?) ON CONFLICT(uid) DO UPDATE SET failures=CASE WHEN started+300000<=excluded.started THEN 1 ELSE failures+1 END,started=CASE WHEN started+300000<=excluded.started THEN excluded.started ELSE started END`).run(user.uid, now());
    audit(user.uid, 'verification_failed');
    reject(message, 401, code);
  }
  function session(user, token) {
    const row = token && db.prepare("SELECT * FROM passkey_sessions WHERE id=? AND uid=? AND expires>? AND (auth_time=? OR (kind='passwordless' AND ?='passkey'))").get(hash(token), user.uid, now(), user.authTime, user.provider || '');
    if (row?.kind === 'passwordless' && (user.provider !== 'passkey' || row.auth_time <= resetAfter(user.uid))) return null;
    return row || null;
  }
  function recentFactor(user, token) {
    const passwordAge = now()/1000 - user.authTime;
    if (!Number.isFinite(user.authTime) || user.authTime <= resetAfter(user.uid) || passwordAge > 600 || user.authTime > now()/1000+60) reject('Sign in again before adding a passkey. This stays available for 10 minutes.', 401, 'REAUTH_REQUIRED');
    const row = session(user, token);
    if (!row || row.kind !== 'full' || row.created + 600000 <= now()) reject('Sign in with a second factor before adding a passkey.', 401, 'PASSKEY_REQUIRED');
  }
  function requireSession(user, token, recovery = false) {
    fresh(user);
    const row = session(user, token);
    if (!row || (!recovery && row.kind !== 'full') || row.created + 600000 <= now()) reject('Verify your passkey again before changing security settings.', 401, 'PASSKEY_REQUIRED');
  }
  function issue(user, kind = 'full') {
    const token = random();
    db.prepare('DELETE FROM passkey_sessions WHERE expires<=?').run(now());
    db.prepare('INSERT INTO passkey_sessions VALUES(?,?,?,?,?,?)').run(hash(token), user.uid, user.authTime, kind, now(), now() + (kind === 'recovery' ? 600000 : 8*3600000));
    db.prepare('DELETE FROM passkey_attempts WHERE uid=?').run(user.uid);
    return token;
  }
  function rotate(user) {
    const codes = Array.from({ length: 8 }, () => crypto.randomBytes(16).toString('hex').match(/.{4}/g).join('-'));
    db.prepare('DELETE FROM passkey_recovery WHERE uid=?').run(user.uid);
    for (const code of codes) db.prepare('INSERT INTO passkey_recovery VALUES(?,?)').run(user.uid, hash(user.uid+':'+code.replaceAll('-', '')));
    audit(user.uid, 'recovery_codes_rotated');
    return codes;
  }
  function challenge(user, flow, kind, value) {
    db.prepare('DELETE FROM passkey_challenges WHERE expires<=?').run(now());
    const id = random();
    db.prepare('INSERT INTO passkey_challenges VALUES(?,?,?,?,?,?,?,?)').run(id, user.uid, user.authTime, hash(flow), kind, value, now()+300000, epoch(user.uid));
    return id;
  }
  function guardEnrollment(user, token) {
    const hasPasskey = credentials(user.uid).length > 0;
    const active = Boolean(db.prepare('SELECT 1 FROM passkey_totp WHERE uid=? AND confirmed=1').get(user.uid));
    if (!hasPasskey && !active) return;
    fresh(user);
    const row = session(user, token);
    if (!row || row.kind !== 'full' || row.created + 600000 <= now()) reject(hasPasskey ? 'Verify your passkey before setting up Microsoft Authenticator.' : 'Verify Microsoft Authenticator again before replacing it.', 401, 'PASSKEY_REQUIRED');
  }
  function take(user, flow, kind, id) {
    fresh(user); allowed(user);
    // Consume before asynchronous signature verification so concurrent replays cannot succeed.
    const row = db.prepare('DELETE FROM passkey_challenges WHERE id=? AND uid=? AND auth_time=? AND flow=? AND kind=? RETURNING *').get(String(id || ''), user.uid, user.authTime, hash(flow), kind);
    if (!row || row.expires <= now()) reject('This request expired. Start verification again.', 400, 'CHALLENGE_EXPIRED');
    checkEpoch(user, row);
    return row;
  }
  return {
    db, close: () => db.close(),
    validSession: (user, token) => {
      const row = session(user, token);
      return ['full', 'passwordless'].includes(row?.kind)
        && Boolean(db.prepare('SELECT 1 FROM passkey_totp WHERE uid=? AND confirmed=1').get(user.uid));
    },
    expiresAt: (user, token) => session(user, token)?.expires || 0,
    status(user, token) {
      const row = session(user, token);
      const enrolled = credentials(user.uid).length > 0;
      const authenticator = Boolean(db.prepare('SELECT 1 FROM passkey_totp WHERE uid=? AND confirmed=1').get(user.uid));
      return { enrolled, authenticator, credentialIds: credentials(user.uid).map(item => item.id), verified: ['full', 'passwordless'].includes(row?.kind) && authenticator, recovery: row?.kind === 'recovery', needsReauthentication: !Number.isFinite(user.authTime) || user.authTime <= resetAfter(user.uid) || now()/1000-user.authTime > 300, emailVerified: true };
    },
    async loginOptions(flow) {
      const options = await generateAuthenticationOptions({ rpID, userVerification: 'required', timeout: 60000 });
      return { options, requestId: challenge({ uid: '', authTime: 0 }, flow, 'login', options.challenge) };
    },
    async login(flow, body) {
      // Consume the anonymous, browser-bound challenge before awaiting signature verification.
      const pending = db.prepare("DELETE FROM passkey_challenges WHERE id=? AND uid='' AND flow=? AND kind='login' RETURNING *").get(String(body.requestId || ''), hash(flow));
      if (!pending || pending.expires <= now()) reject('This request expired. Start sign-in again.', 400, 'CHALLENGE_EXPIRED');
      const row = db.prepare('SELECT * FROM passkey_credentials WHERE id=?').get(String(body.response?.id || ''));
      if (!row) reject('This passkey is no longer linked to HAS-Station. Sign in with your password to bind this phone again.', 401, 'PASSKEY_NOT_REGISTERED');
      const user = { uid: row.uid, authTime: Math.floor(now()/1000), provider: 'passkey' };
      allowed(user);
      const pendingEpoch = { epoch: epoch(user.uid) };
      const handle = body.response?.response?.userHandle;
      if (handle && handle !== crypto.createHash('sha256').update(user.uid).digest('base64url')) return failed(user);
      let result;
      try {
        result = await verifyAuthenticationResponse({ response: body.response, expectedChallenge: pending.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true, credential: { id: row.id, publicKey: new Uint8Array(row.public_key), counter: row.counter, transports: JSON.parse(row.transports) } });
      } catch { return failed(user); }
      if (!result.verified) return failed(user);
      return db.transaction(() => {
        checkEpoch(user, pendingEpoch);
        if (user.authTime <= resetAfter(user.uid)) reject('Sign in again.', 401);
        const updated = db.prepare('UPDATE passkey_credentials SET counter=?,last_used=? WHERE id=? AND uid=? AND counter=?').run(result.authenticationInfo.newCounter, now(), row.id, user.uid, row.counter);
        if (!updated.changes) reject('Passkey changed. Sign in again.', 401);
        audit(user.uid, 'passkey_login');
        return { uid: user.uid, token: issue(user, 'passwordless') };
      })();
    },
    async beginTotp(user, token) {
      fresh(user); allowed(user);
      guardEnrollment(user, token);
      let pending = db.prepare('SELECT * FROM passkey_totp_pending WHERE uid=?').get(user.uid);
      if (!pending) {
        pending = { secret: generateSecret(), created: now() };
        db.prepare('INSERT INTO passkey_totp_pending VALUES(?,?,?)').run(user.uid, pending.secret, pending.created);
        audit(user.uid, 'totp_enrollment_started');
      }
      const uri = keyUri({ secret: pending.secret, account: user.email || user.uid });
      let qr = '';
      try { qr = await QRCode.toDataURL(uri, { margin: 1, width: 220, errorCorrectionLevel: 'M' }); } catch { qr = ''; }
      return { enrolling: true, secret: pending.secret.match(/.{4}/g).join(' '), qr, replaces: Boolean(db.prepare('SELECT 1 FROM passkey_totp WHERE uid=? AND confirmed=1').get(user.uid)) };
    },
    acceptTotp(user, secret, code, missing, lastCounter = -1) {
      fresh(user); allowed(user);
      if (!secret) reject(missing, 400, 'TOTP_MISSING');
      const result = classifyCode(secret, code, now());
      if (result.kind === 'format') reject('Enter the 6-digit code from Microsoft Authenticator.', 400, 'TOTP_FORMAT');
      if (result.kind === 'wrong') return failed(user, 'That code is wrong. Check Microsoft Authenticator and try again.', 'TOTP_WRONG');
      if (result.kind === 'expired') return failed(user, 'That code has expired. Use the current code in Microsoft Authenticator.', 'TOTP_EXPIRED');
      if (result.step <= lastCounter) reject('That code was already used. Wait for the next code.', 401, 'TOTP_REPLAY');
      db.prepare('DELETE FROM passkey_totp_replay WHERE expires<=?').run(now());
      const saved = db.prepare('INSERT OR IGNORE INTO passkey_totp_replay VALUES(?,?,?,?)').run(user.uid, result.step, hash(secret), now() + 90000);
      if (!saved.changes) reject('That code was already used. Wait for the next code.', 401, 'TOTP_REPLAY');
      return result.step;
    },
    confirmTotp(user, code, token) {
      guardEnrollment(user, token);
      const pending = db.prepare('SELECT * FROM passkey_totp_pending WHERE uid=?').get(user.uid);
      const step = this.acceptTotp(user, pending?.secret, code, 'Start Microsoft Authenticator setup again.');
      return db.transaction(() => {
        db.prepare('INSERT INTO passkey_totp(uid,secret,created,confirmed,last_counter) VALUES(?,?,?,1,?) ON CONFLICT(uid) DO UPDATE SET secret=excluded.secret,created=excluded.created,confirmed=1,last_counter=excluded.last_counter').run(user.uid, pending.secret, pending.created, step);
        db.prepare('DELETE FROM passkey_totp_pending WHERE uid=?').run(user.uid);
        audit(user.uid, 'totp_enrolled');
        return { token: issue(user) };
      })();
    },
    verifyTotp(user, code) {
      const active = db.prepare('SELECT * FROM passkey_totp WHERE uid=? AND confirmed=1').get(user.uid);
      const step = this.acceptTotp(user, active?.secret, code, 'Set up Microsoft Authenticator first.', active?.last_counter ?? -1);
      db.prepare('UPDATE passkey_totp SET last_counter=? WHERE uid=? AND confirmed=1').run(step, user.uid);
      audit(user.uid, 'totp_verified');
      return { token: issue(user) };
    },
    resetTotp(user, token) {
      requireSession(user, token);
      db.prepare('DELETE FROM passkey_totp WHERE uid=?').run(user.uid);
      db.prepare('DELETE FROM passkey_totp_pending WHERE uid=?').run(user.uid);
      db.prepare('DELETE FROM passkey_totp_replay WHERE uid=?').run(user.uid);
      audit(user.uid, 'totp_reset');
      return { ok: true };
    },
    async registrationOptions(user, flow, token) {
      fresh(user); allowed(user);
      const rows = credentials(user.uid);
      const hasAuthenticator = Boolean(db.prepare('SELECT 1 FROM passkey_totp WHERE uid=? AND confirmed=1').get(user.uid));
      if (!hasAuthenticator) reject('Set up Microsoft Authenticator before registering a passkey.', 403, 'TOTP_REQUIRED');
      if (rows.length) session(user, token)?.kind === 'recovery' ? requireSession(user, token, true) : recentFactor(user, token);
      else {
        const row = session(user, token);
        if (!row || !['setup','full'].includes(row.kind) || row.created + 600000 <= now()) reject('Verify Microsoft Authenticator before registering your first passkey.', 401, 'PASSKEY_REQUIRED');
      }
      if (rows.length >= 10) reject('You can register up to ten passkeys.');
      const options = await generateRegistrationOptions({ rpName: 'HAS-STATION', rpID, userName: user.email || user.uid, userID: crypto.createHash('sha256').update(user.uid).digest(), attestationType: 'none', supportedAlgorithmIDs: [-7, -257], excludeCredentials: rows.map(row => ({ id: row.id, transports: JSON.parse(row.transports) })), authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' }, timeout: 60000 });
      return { options, requestId: challenge(user, flow, 'register', options.challenge) };
    },
    async register(user, flow, token, body) {
      const pending = take(user, flow, 'register', body.requestId);
      const hadCredentials = credentials(user.uid).length > 0;
      const hasAuthenticator = Boolean(db.prepare('SELECT 1 FROM passkey_totp WHERE uid=? AND confirmed=1').get(user.uid));
      if (!hasAuthenticator) reject('Set up Microsoft Authenticator before registering a passkey.', 403, 'TOTP_REQUIRED');
      if (hadCredentials) session(user, token)?.kind === 'recovery' ? requireSession(user, token, true) : recentFactor(user, token);
      else {
        const row = session(user, token);
        if (!row || !['setup','full'].includes(row.kind) || row.created + 600000 <= now()) reject('Verify Microsoft Authenticator before registering your first passkey.', 401, 'PASSKEY_REQUIRED');
      }
      let result;
      try { result = await verifyRegistrationResponse({ response: body.response, expectedChallenge: pending.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }); }
      catch { return failed(user); }
      if (!result.verified || !result.registrationInfo) return failed(user);
      return db.transaction(() => {
        checkEpoch(user, pending);
        // Recheck after await: another browser may have finished first-time enrollment.
        const currentCredentials = credentials(user.uid);
        const currentAuthenticator = Boolean(db.prepare('SELECT 1 FROM passkey_totp WHERE uid=? AND confirmed=1').get(user.uid));
        if (!currentAuthenticator) reject('Set up Microsoft Authenticator before registering a passkey.', 403, 'TOTP_REQUIRED');
        if (currentCredentials.length && !hadCredentials) reject('A passkey was already registered during initial setup. Sign in again to add another.', 409, 'PASSKEY_REQUIRED');
        if (currentCredentials.length) session(user, token)?.kind === 'recovery' ? requireSession(user, token, true) : recentFactor(user, token);
        else {
          const row = session(user, token);
          if (!row || !['setup','full'].includes(row.kind) || row.created + 600000 <= now()) reject('Verify Microsoft Authenticator before registering your first passkey.', 401, 'PASSKEY_REQUIRED');
        }
        if (credentials(user.uid).length >= 10) reject('You can register up to ten passkeys.');
        const { credential } = result.registrationInfo;
        if (db.prepare('SELECT 1 FROM passkey_credentials WHERE id=?').get(credential.id)) reject('This passkey is already registered.');
        db.prepare('INSERT INTO passkey_credentials(id,uid,public_key,counter,transports,name,created,last_used) VALUES(?,?,?,?,?,?,?,NULL)').run(credential.id, user.uid, Buffer.from(credential.publicKey), credential.counter, JSON.stringify(credential.transports || []), String(body.name || 'Passkey').trim().slice(0,80) || 'Passkey', now());
        audit(user.uid, 'passkey_registered');
        let recoveryCodes = hadCredentials ? undefined : rotate(user);
        const previous = session(user, token);
        if (previous?.kind === 'recovery') {
          db.prepare('DELETE FROM passkey_sessions WHERE uid=?').run(user.uid);
          db.prepare('DELETE FROM passkey_challenges WHERE uid=?').run(user.uid);
          invalidatePending(user.uid);
          recoveryCodes = rotate(user);
          audit(user.uid, 'recovery_completed');
        }
        return { token: issue(user), recoveryCodes, credentialId: credential.id };
      })();
    },
    async authenticationOptions(user, flow) {
      fresh(user); allowed(user);
      const rows = credentials(user.uid);
      if (!rows.length) reject('Create a passkey first.');
      const options = await generateAuthenticationOptions({ rpID, userVerification: 'preferred', allowCredentials: rows.map(row => ({ id: row.id, transports: JSON.parse(row.transports) })), timeout: 60000 });
      return { options, requestId: challenge(user, flow, 'authenticate', options.challenge) };
    },
    async authenticate(user, flow, body) {
      const pending = take(user, flow, 'authenticate', body.requestId);
      const row = db.prepare('SELECT * FROM passkey_credentials WHERE id=? AND uid=?').get(String(body.response?.id || ''), user.uid);
      if (!row) return failed(user);
      let result;
      try { result = await verifyAuthenticationResponse({ response: body.response, expectedChallenge: pending.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true, credential: { id: row.id, publicKey: new Uint8Array(row.public_key), counter: row.counter, transports: JSON.parse(row.transports) } }); }
      catch { return failed(user); }
      if (!result.verified) return failed(user);
      return db.transaction(() => {
        checkEpoch(user, pending);
        const updated = db.prepare('UPDATE passkey_credentials SET counter=?,last_used=? WHERE id=? AND uid=? AND counter=?').run(result.authenticationInfo.newCounter, now(), row.id, user.uid, row.counter);
        if (!updated.changes) reject('Passkey changed. Verify again.');
        audit(user.uid, 'passkey_verified');
        return { token: issue(user) };
      })();
    },
    recover(user, code) {
      fresh(user); allowed(user);
      const normalized = String(code || '').replaceAll('-', '').toLowerCase();
      if (!/^[a-f0-9]{32}$/.test(normalized)) return failed(user);
      return db.transaction(() => {
        const used = db.prepare('DELETE FROM passkey_recovery WHERE uid=? AND hash=?').run(user.uid, hash(user.uid+':'+normalized));
        if (!used.changes) return null;
        db.prepare('DELETE FROM passkey_sessions WHERE uid=?').run(user.uid);
        db.prepare('DELETE FROM passkey_challenges WHERE uid=?').run(user.uid);
        invalidatePending(user.uid);
        audit(user.uid, 'recovery_code_used');
        return { token: issue(user, 'recovery'), recovery: true };
      })() || failed(user);
    },
    list(user, token) {
      requireSession(user, token);
      return { credentials: credentials(user.uid).map(({ id, name, created, last_used }) => ({ id, name, created, lastUsed: last_used || null })), recoveryCodesRemaining: db.prepare('SELECT count(*) AS n FROM passkey_recovery WHERE uid=?').get(user.uid).n, authenticator: Boolean(db.prepare('SELECT 1 FROM passkey_totp WHERE uid=? AND confirmed=1').get(user.uid)) };
    },
    remove(user, token, id) {
      requireSession(user, token);
      db.transaction(() => {
        const activeAuthenticator = Boolean(db.prepare('SELECT 1 FROM passkey_totp WHERE uid=? AND confirmed=1').get(user.uid));
        if (credentials(user.uid).length <= 1 && !activeAuthenticator) reject('Add another passkey or set up Microsoft Authenticator before removing your last passkey.');
        const removed = db.prepare('DELETE FROM passkey_credentials WHERE id=? AND uid=?').run(String(id || ''), user.uid);
        if (!removed.changes) reject('Passkey not found.', 404);
        // Removing a lost credential also invalidates other signed-in browsers.
        db.prepare('DELETE FROM passkey_sessions WHERE uid=? AND id<>?').run(user.uid, hash(token));
        db.prepare('DELETE FROM passkey_challenges WHERE uid=?').run(user.uid);
        invalidatePending(user.uid);
        audit(user.uid, 'passkey_removed');
      })();
    },
    rotateRecovery(user, token) { requireSession(user, token); return db.transaction(() => rotate(user))(); },
    logout(token) { if (token) db.prepare('DELETE FROM passkey_sessions WHERE id=?').run(hash(token)); },
    reset(uid, actor, reason) {
      if (!uid || !actor || String(reason).trim().length < 10) reject('UID, operator and an identity-verification reason are required.');
      db.transaction(() => {
        for (const table of ['passkey_credentials','passkey_sessions','passkey_challenges','passkey_recovery','passkey_attempts','passkey_totp','passkey_totp_pending','passkey_totp_replay']) db.prepare(`DELETE FROM ${table} WHERE uid=?`).run(uid);
        invalidatePending(uid);
        db.prepare('UPDATE passkey_accounts SET reset_after=? WHERE uid=?').run(Math.floor(now()/1000), uid);
        audit(uid, 'admin_reset: '+String(reason).slice(0,300), actor);
      })();
    },
  };
}
