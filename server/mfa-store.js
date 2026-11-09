import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import * as OTPAuth from 'otpauth';

const fail = (message, status = 400, code = 'MFA_ERROR') => { throw Object.assign(new Error(message), { status, code }); };
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
export function createMfaStore({ filename, encryptionKey, now = Date.now }) {
  const key = Buffer.from(encryptionKey || '', 'base64');
  if (key.length !== 32) throw new Error('MFA encryption key must contain 32 random bytes');
  const db = new Database(filename);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.exec(`
    CREATE TABLE IF NOT EXISTS mfa_enrollments(uid TEXT PRIMARY KEY,secret TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 0,expires INTEGER NOT NULL,last_counter INTEGER NOT NULL DEFAULT -1);
    CREATE TABLE IF NOT EXISTS mfa_sessions(id_hash TEXT PRIMARY KEY,uid TEXT NOT NULL,auth_time INTEGER NOT NULL,expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS mfa_sessions_uid ON mfa_sessions(uid);
    CREATE TABLE IF NOT EXISTS mfa_recovery(uid TEXT NOT NULL,code_hash TEXT NOT NULL,PRIMARY KEY(uid,code_hash));
    CREATE TABLE IF NOT EXISTS mfa_attempts(uid TEXT PRIMARY KEY,failures INTEGER NOT NULL,started INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS mfa_audit(id INTEGER PRIMARY KEY,uid TEXT NOT NULL,action TEXT NOT NULL,at INTEGER NOT NULL);
  `);
  function seal(uid, secret) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(uid));
    const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
  }
  function open(uid, value) {
    const data = Buffer.from(value, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
    decipher.setAAD(Buffer.from(uid));
    decipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
  }
  function totp(uid, email, secret) {
    return new OTPAuth.TOTP({ issuer: 'HAS-STATION', label: email || uid, algorithm: 'SHA1', digits: 6, period: 30, secret: OTPAuth.Secret.fromBase32(secret) });
  }
  const enrollment = uid => db.prepare('SELECT * FROM mfa_enrollments WHERE uid=?').get(uid);
  const audit = (uid, action) => db.prepare('INSERT INTO mfa_audit(uid,action,at) VALUES(?,?,?)').run(uid, action, now());
  function fresh(user) {
    if (!Number.isFinite(user.authTime) || now() / 1000 - user.authTime > 300 || user.authTime > now() / 1000 + 60) {
      fail('Please sign in again before verifying your authenticator.', 401, 'REAUTH_REQUIRED');
    }
    if (!user.emailVerified) fail('Verify your email address before setting up your authenticator.', 403, 'EMAIL_VERIFICATION_REQUIRED');
  }
  function allowed(uid) {
    const row = db.prepare('SELECT * FROM mfa_attempts WHERE uid=?').get(uid);
    if (row && row.started + 300000 > now() && row.failures >= 5) fail('Too many attempts. Try again in five minutes.', 429, 'MFA_RATE_LIMIT');
  }
  function failure(uid) {
    db.prepare(`INSERT INTO mfa_attempts VALUES(?,1,?) ON CONFLICT(uid) DO UPDATE SET
      failures=CASE WHEN started + 300000 <= excluded.started THEN 1 ELSE failures+1 END,
      started=CASE WHEN started + 300000 <= excluded.started THEN excluded.started ELSE started END`).run(uid, now());
    audit(uid, 'verification_failed');
    fail('Invalid or already used code. Enter the latest code from Microsoft Authenticator.', 400, 'INVALID_CODE');
  }
  function validTotp(user, row, code) {
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
    const delta = totp(user.uid, user.email, open(user.uid, row.secret)).validate({ token: code, window: 1, timestamp: now() });
    if (delta === null) return false;
    const counter = Math.floor(now() / 30000) + delta;
    if (counter <= row.last_counter) return false;
    db.prepare('UPDATE mfa_enrollments SET last_counter=? WHERE uid=?').run(counter, user.uid);
    return true;
  }
  function createSession(user) {
    const token = crypto.randomBytes(32).toString('base64url');
    db.prepare('DELETE FROM mfa_sessions WHERE expires<=?').run(now());
    db.prepare('INSERT INTO mfa_sessions VALUES(?,?,?,?)').run(digest(token), user.uid, user.authTime, now() + 8 * 3600000);
    db.prepare('DELETE FROM mfa_attempts WHERE uid=?').run(user.uid);
    return token;
  }
  function recoveryHash(uid, code) {
    return crypto.createHmac('sha256', key).update(uid + ':' + code.replaceAll('-', '').toLowerCase()).digest('hex');
  }
  const consume = db.transaction((user, code, enrolling) => {
    const row = enrollment(user.uid);
    if (!row || Boolean(row.enabled) === enrolling || enrolling && row.expires <= now()) return null;
    let verified = validTotp(user, row, code);
    let recovery = false;
    if (!verified && !enrolling && typeof code === 'string' && /^[a-fA-F0-9-]{20,23}$/.test(code)) {
      recovery = Boolean(db.prepare('DELETE FROM mfa_recovery WHERE uid=? AND code_hash=?').run(user.uid, recoveryHash(user.uid, code)).changes);
      verified = recovery;
    }
    if (!verified) return null;
    let codes;
    if (enrolling) {
      db.prepare('UPDATE mfa_enrollments SET enabled=1,expires=0 WHERE uid=?').run(user.uid);
      db.prepare('DELETE FROM mfa_recovery WHERE uid=?').run(user.uid);
      codes = Array.from({ length: 8 }, () => crypto.randomBytes(10).toString('hex').match(/.{5}/g).join('-'));
      for (const code of codes) db.prepare('INSERT INTO mfa_recovery VALUES(?,?)').run(user.uid, recoveryHash(user.uid, code));
    }
    const token = createSession(user);
    audit(user.uid, enrolling ? 'enrolled' : recovery ? 'recovery_login' : 'verified');
    return { token, recoveryCodes: codes, usedRecovery: recovery };
  });
  return {
    db,
    status(user, token) {
      return { enrolled: Boolean(enrollment(user.uid)?.enabled), verified: this.validSession(user, token), emailVerified: user.emailVerified, needsReauthentication: now() / 1000 - user.authTime > 300 };
    },
    begin(user) {
      fresh(user); allowed(user.uid);
      if (enrollment(user.uid)?.enabled) fail('Authenticator is already enrolled.', 409);
      const secret = new OTPAuth.Secret({ size: 20 }).base32;
      db.prepare('INSERT INTO mfa_enrollments VALUES(?,?,0,?,-1) ON CONFLICT(uid) DO UPDATE SET secret=excluded.secret,enabled=0,expires=excluded.expires,last_counter=-1').run(user.uid, seal(user.uid, secret), now() + 600000);
      audit(user.uid, 'enrollment_started');
      return { secret, uri: totp(user.uid, user.email, secret).toString() };
    },
    complete(user, code, enrolling = false) {
      fresh(user); allowed(user.uid);
      const result = consume(user, code, enrolling);
      if (!result) failure(user.uid);
      return result;
    },
    validSession(user, token) {
      if (!token || !enrollment(user.uid)?.enabled) return false;
      const session = db.prepare('SELECT uid,auth_time,expires FROM mfa_sessions WHERE id_hash=?').get(digest(token));
      return Boolean(session && session.uid === user.uid && session.auth_time === user.authTime && session.expires > now());
    },
    expiresAt(token) { return token ? db.prepare('SELECT expires FROM mfa_sessions WHERE id_hash=?').get(digest(token))?.expires || 0 : 0; },
    logout(token) { if (token) db.prepare('DELETE FROM mfa_sessions WHERE id_hash=?').run(digest(token)); },
    close() { db.close(); },
  };
}
