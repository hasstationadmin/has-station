import crypto from 'node:crypto';
import fs from 'node:fs';
import Database from 'better-sqlite3';
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';

export const reject = (message, status = 400, code = 'PASSKEY_ERROR') => { throw Object.assign(new Error(message), { status, code }); };

const hash = value => crypto.createHash('sha256').update(String(value)).digest('hex');
const random = () => crypto.randomBytes(32).toString('base64url');
export function createPasskeyStore({ filename, origin, now = Date.now, isPrivileged = () => false, allowInitialEnrollment = () => false, allowPasswordOnly = () => false }) {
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
  db.exec(`CREATE TABLE IF NOT EXISTS passkey_enrollment_grants(uid TEXT PRIMARY KEY,actor TEXT NOT NULL,reason TEXT NOT NULL,expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS passkey_enrollment_history(id INTEGER PRIMARY KEY,uid TEXT NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL,authorized_at INTEGER NOT NULL,expires INTEGER NOT NULL,used_at INTEGER);
    CREATE TABLE IF NOT EXISTS passkey_security_mail(id INTEGER PRIMARY KEY,uid TEXT NOT NULL,event TEXT NOT NULL,at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL DEFAULT 0,message_id TEXT,error TEXT);
    CREATE TABLE IF NOT EXISTS passkey_security_events(id INTEGER PRIMARY KEY,uid TEXT NOT NULL,action TEXT NOT NULL,actor TEXT NOT NULL,at INTEGER NOT NULL,previous_hash TEXT NOT NULL,event_hash TEXT NOT NULL);`);
  // Backup sign-in by emailed one-time code (2026-11-30). Separate from the retired passkey_email_* tables.
  db.exec(`CREATE TABLE IF NOT EXISTS passkey_email_codes(uid TEXT PRIMARY KEY,code_hash TEXT NOT NULL,auth_time INTEGER NOT NULL,flow TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS passkey_email_code_sends(uid TEXT NOT NULL,at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS passkey_email_code_sends_uid ON passkey_email_code_sends(uid,at);`);
  const sessionColumns = db.prepare('PRAGMA table_info(passkey_sessions)').all();
  for (const [column, definition] of [['last_activity', 'INTEGER NOT NULL DEFAULT 0'], ['verified_at', 'INTEGER NOT NULL DEFAULT 0'], ['factor', "TEXT NOT NULL DEFAULT 'legacy'"]]) {
    if (!sessionColumns.some(item => item.name === column)) db.exec(`ALTER TABLE passkey_sessions ADD COLUMN ${column} ${definition}`);
  }
  // Old sessions have no defensible activity/factor history. Reauthenticate once.
  db.prepare('DELETE FROM passkey_sessions WHERE last_activity=0 OR verified_at=0').run();
  db.prepare("DELETE FROM passkey_sessions WHERE kind='recovery'").run();
  const mailEvents = new Set(['passkey_registered','passkey_removed','recovery_codes_rotated','recovery_code_used','recovery_completed','enrollment_authorized','authenticator_retired','sessions_revoked']);
  const writeAudit = db.transaction((uid, action, actor = uid) => {
    db.prepare('INSERT INTO passkey_audit(uid,action,actor,at) VALUES(?,?,?,?)').run(uid, action, actor, now());
    const at = now(), previous = db.prepare('SELECT event_hash FROM passkey_security_events ORDER BY id DESC LIMIT 1').get()?.event_hash || '';
    db.prepare('INSERT INTO passkey_security_events(uid,action,actor,at,previous_hash,event_hash) VALUES(?,?,?,?,?,?)').run(uid,action,actor,at,previous,hash(JSON.stringify([uid,action,actor,at,previous])));
    if (mailEvents.has(action) || action.startsWith('admin_reset:')) db.prepare('INSERT INTO passkey_security_mail(uid,event,at) VALUES(?,?,?)').run(uid,action,at);
  });
  const audit = (...args) => writeAudit.immediate(...args);
  const credentialColumns = db.prepare('PRAGMA table_info(passkey_credentials)').all();
  if (credentialColumns.length && !credentialColumns.some(column => column.name === 'last_used')) db.exec('ALTER TABLE passkey_credentials ADD COLUMN last_used INTEGER');
  for (const [column, definition] of [['device_type', "TEXT NOT NULL DEFAULT 'unknown'"], ['backed_up', 'INTEGER NOT NULL DEFAULT 0'], ['user_verified', 'INTEGER NOT NULL DEFAULT 0']]) {
    if (!credentialColumns.some(item => item.name === column)) db.exec(`ALTER TABLE passkey_credentials ADD COLUMN ${column} ${definition}`);
  }
  const totpColumns = db.prepare('PRAGMA table_info(passkey_totp)').all();
  if (totpColumns.length && !totpColumns.some(column => column.name === 'confirmed')) db.exec('ALTER TABLE passkey_totp ADD COLUMN confirmed INTEGER NOT NULL DEFAULT 1');
  if (totpColumns.length && !totpColumns.some(column => column.name === 'last_counter')) db.exec('ALTER TABLE passkey_totp ADD COLUMN last_counter INTEGER NOT NULL DEFAULT -1');
  const replayColumns = db.prepare('PRAGMA table_info(passkey_totp_replay)').all();
  if (replayColumns.length && !replayColumns.some(column => column.name === 'secret_hash')) db.exec('DROP TABLE passkey_totp_replay');
  db.exec('CREATE TABLE IF NOT EXISTS passkey_totp_replay(uid TEXT NOT NULL,step INTEGER NOT NULL,secret_hash TEXT NOT NULL DEFAULT \'\',expires INTEGER NOT NULL,PRIMARY KEY(uid,step,secret_hash))');
  const epoch = uid => db.prepare('SELECT epoch FROM passkey_accounts WHERE uid=?').get(uid)?.epoch || 0;
  const invalidatePending = uid => db.prepare('INSERT INTO passkey_accounts VALUES(?,1,0) ON CONFLICT(uid) DO UPDATE SET epoch=epoch+1').run(uid);
  const checkEpoch = (user, pending) => { if (pending.epoch !== epoch(user.uid)) reject('Security settings changed. Sign in again.', 401, 'REAUTH_REQUIRED'); };
  const credentials = uid => db.prepare('SELECT * FROM passkey_credentials WHERE uid=? ORDER BY created,id').all(uid);
  const resetAfter = uid => db.prepare('SELECT reset_after FROM passkey_accounts WHERE uid=?').get(uid)?.reset_after || 0;
  function fresh(user) {
    if (!Number.isFinite(user.authTime) || user.authTime <= resetAfter(user.uid) || user.provider !== 'passkey' && now()/1000-user.authTime > 300 || user.authTime > now()/1000+60) reject('Sign in again to continue.', 401, 'REAUTH_REQUIRED');
  }
  function allowed(user) {
    const row = db.prepare('SELECT * FROM passkey_attempts WHERE uid=?').get(user.uid);
    if (row && row.started + 300000 > now() && row.failures >= 5) reject('Too many attempts. Wait five minutes before trying again.', 429, 'PASSKEY_RATE_LIMIT');
  }
  function failed(user, message = 'Verification failed. Try your passkey again or contact your administrator for a security reset.', code = 'PASSKEY_ERROR') {
    db.prepare(`INSERT INTO passkey_attempts VALUES(?,1,?) ON CONFLICT(uid) DO UPDATE SET failures=CASE WHEN started+300000<=excluded.started THEN 1 ELSE failures+1 END,started=CASE WHEN started+300000<=excluded.started THEN excluded.started ELSE started END`).run(user.uid, now());
    audit(user.uid, 'verification_failed');
    reject(message, 401, code);
  }
  function session(user, token) {
    const row = token && db.prepare("SELECT * FROM passkey_sessions WHERE id=? AND uid=? AND expires>? AND (auth_time=? OR (kind='passwordless' AND ?='passkey'))").get(hash(token), user.uid, now(), user.authTime, user.provider || '');
    if (row?.kind === 'passwordless' && (user.provider !== 'passkey' || row.auth_time <= resetAfter(user.uid))) return null;
    if (row && row.last_activity + (isPrivileged(user) ? 15 : 30)*60000 <= now()) {
      db.prepare('DELETE FROM passkey_sessions WHERE id=?').run(row.id);
      audit(user.uid, 'session_idle_expired');
      return null;
    }
    if(row?.factor==='password'&&(!allowPasswordOnly(user)||user.authTime<=resetAfter(user.uid)))return null;
    return row || null;
  }
  function recentFactor(user, token) {
    const row = session(user, token);
    if (!row || !['full','passwordless'].includes(row.kind) || row.verified_at + 300000 <= now()) reject('Verify your passkey again before adding a credential.', 401, 'PASSKEY_REAUTH_REQUIRED');
    if (credentials(user.uid).length && row.factor !== 'passkey') reject('Verify an existing passkey before adding a credential. If you lost all passkeys, contact your administrator for a security reset.', 401, 'PASSKEY_REAUTH_REQUIRED');
  }
  function requireSession(user, token) {
    const row = session(user, token);
    if (!row || (!['full','passwordless'].includes(row.kind) || row.factor !== 'passkey') || row.verified_at + 300000 <= now()) reject('Verify your passkey again before changing security settings.', 401, 'PASSKEY_REAUTH_REQUIRED');
  }
  function issue(user, kind = 'full', factor = 'passkey', previous = null) {
    const token = random();
    db.prepare('DELETE FROM passkey_sessions WHERE expires<=?').run(now());
    db.prepare('INSERT INTO passkey_sessions(id,uid,auth_time,kind,created,expires,last_activity,verified_at,factor) VALUES(?,?,?,?,?,?,?,?,?)').run(hash(token), user.uid, user.authTime, kind, previous?.created || now(), Math.min(previous?.expires || Infinity, now() + (factor === 'email' ? 4 : 8)*3600000), now(), now(), factor);
    db.prepare('DELETE FROM passkey_attempts WHERE uid=?').run(user.uid);
    return token;
  }
  function challenge(user, flow, kind, value) {
    db.prepare('DELETE FROM passkey_challenges WHERE expires<=?').run(now());
    const id = random();
    db.prepare('INSERT INTO passkey_challenges VALUES(?,?,?,?,?,?,?,?)').run(id, user.uid, user.authTime, hash(flow), kind, value, now()+300000, epoch(user.uid));
    return id;
  }
  function take(user, flow, kind, id) {
    fresh(user); allowed(user);
    // Consume before asynchronous signature verification so concurrent replays cannot succeed.
    const row = db.prepare('DELETE FROM passkey_challenges WHERE id=? AND uid=? AND auth_time=? AND flow=? AND kind=? RETURNING *').get(String(id || ''), user.uid, user.authTime, hash(flow), kind);
    if (!row || row.expires <= now()) reject('This request expired. Start verification again.', 400, 'CHALLENGE_EXPIRED');
    checkEpoch(user, row);
    return row;
  }
  function initialEnrollmentAllowed(user) {
    return user.provider === 'password' && user.emailVerified === true && resetAfter(user.uid) === 0 &&
      !credentials(user.uid).length && !db.prepare("SELECT 1 FROM passkey_audit WHERE uid=? AND action='passkey_registered' LIMIT 1").get(user.uid) &&
      allowInitialEnrollment(user) === true;
  }
  function passwordEnrollmentAllowed(user) {
    return user.provider === 'password' && user.emailVerified === true && Number.isFinite(user.authTime) &&
      user.authTime > resetAfter(user.uid) && now()/1000-user.authTime <= 300 && user.authTime <= now()/1000+60;
  }
  function deviceRegistrationAccess(user) {
    fresh(user); allowed(user);
    if (!passwordEnrollmentAllowed(user)) reject('Sign in with your password again to add this device.', 401, 'REAUTH_REQUIRED');
  }
  function registrationAccess(user, token) {
    allowed(user);
    const row = session(user, token);
    if (credentials(user.uid).length) return recentFactor(user, token);
    fresh(user);
    const grant = db.prepare('SELECT 1 FROM passkey_enrollment_grants WHERE uid=? AND expires>?').get(user.uid, now());
    if (!grant && !initialEnrollmentAllowed(user)) reject('Your administrator must verify your employee identity and authorize first-time passkey setup. No phone number is needed.', 403, 'ENROLLMENT_APPROVAL_REQUIRED');
  }
  return {
    db, close: () => db.close(),
    validSession: (user, token) => {
      const row = session(user, token);
      return ['full', 'passwordless'].includes(row?.kind) && (['passkey', 'email'].includes(row.factor) || row.factor==='password'&&allowPasswordOnly(user));
    },
    // True when this sign-in was completed with an emailed code (not a passkey).
    emailSession: (user, token) => { const row = session(user, token); return row?.kind === 'full' && row.factor === 'email'; },
    expiresAt: (user, token) => { const row = session(user, token); return row ? Math.min(row.expires, row.last_activity + (isPrivileged(user) ? 15 : 30)*60000) : 0; },
    recentPasskey(user, token) { requireSession(user, token); },
    recordSecurityEvent(uid, action, actor = uid) { audit(uid, action, actor); },
    activity(user, token) {
      const row = session(user, token);
      if (!row || (!['full','passwordless'].includes(row.kind) || !(['passkey', 'email'].includes(row.factor) || row.factor==='password'&&allowPasswordOnly(user)))) reject('Sign in again.', 401, 'PASSKEY_REQUIRED');
      db.prepare('UPDATE passkey_sessions SET last_activity=? WHERE id=?').run(now(), row.id);
      return { expires: row.expires, idleExpires: now() + (isPrivileged(user) ? 15 : 30)*60000 };
    },
    revokeSessions(uid, actor = uid) { db.transaction(() => { db.prepare('DELETE FROM passkey_sessions WHERE uid=?').run(uid); db.prepare('DELETE FROM passkey_challenges WHERE uid=?').run(uid); invalidatePending(uid); audit(uid,'sessions_revoked',actor); })(); },
    authorizeEnrollment(uid, actor, reason) {
      if (!uid || !actor || String(reason).trim().length < 10) reject('Employee UID, operator and identity-verification ticket/method are required.');
      if (credentials(uid).length) reject('This account already has an authenticator. Verify it or ask your administrator for an identity check and security reset.');
      db.transaction(() => {
        const expires=now()+7*86400000;
        db.prepare('INSERT OR REPLACE INTO passkey_enrollment_grants VALUES(?,?,?,?)').run(uid,actor,String(reason).slice(0,500),expires);
        db.prepare('INSERT INTO passkey_enrollment_history(uid,actor,reason,authorized_at,expires) VALUES(?,?,?,?,?)').run(uid,actor,String(reason).slice(0,500),now(),expires);
        audit(uid,'enrollment_authorized',actor);
      })();
    },
    // Backup sign-in: after email + password, a 6-digit code is emailed. 10-minute expiry, single use,
    // 5 wrong entries void it, at most 1 send per 2 minutes and 5 per hour. The code is returned only to the
    // server route that emails it, never to the browser.
    emailCodeStart(user, flow) {
      if (user.provider !== 'password' || user.emailVerified !== true) reject('Sign in with your email and password first.', 401, 'REAUTH_REQUIRED');
      fresh(user); allowed(user);
      const sends = db.prepare('SELECT at FROM passkey_email_code_sends WHERE uid=? AND at>? ORDER BY at DESC').all(user.uid, now() - 3600000);
      if (sends.length && sends[0].at > now() - 120000) reject('A code was just sent. Wait 2 minutes before requesting another.', 429, 'EMAIL_CODE_RATE_LIMIT');
      if (sends.length >= 5) reject('Too many codes requested. Try again in an hour, or use your passkey.', 429, 'EMAIL_CODE_RATE_LIMIT');
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      db.transaction(() => {
        db.prepare('DELETE FROM passkey_email_code_sends WHERE at<=?').run(now() - 3600000);
        db.prepare('INSERT INTO passkey_email_code_sends(uid,at) VALUES(?,?)').run(user.uid, now());
        db.prepare('INSERT OR REPLACE INTO passkey_email_codes(uid,code_hash,auth_time,flow,created,expires,attempts) VALUES(?,?,?,?,?,?,0)').run(user.uid, hash(user.uid + ':' + code), user.authTime, hash(flow), now(), now() + 600000);
      })();
      audit(user.uid, 'email_code_sent');
      return { code, expires: now() + 600000 };
    },
    // Undo a code whose email could not be sent, including its send record, so the person can retry at once.
    emailCodeCancel(user) { db.transaction(() => { db.prepare('DELETE FROM passkey_email_codes WHERE uid=?').run(user.uid); db.prepare('DELETE FROM passkey_email_code_sends WHERE rowid=(SELECT max(rowid) FROM passkey_email_code_sends WHERE uid=?)').run(user.uid); })(); },
    emailCodeVerify(user, flow, value) {
      if (user.provider !== 'password' || user.emailVerified !== true || !Number.isFinite(user.authTime) || user.authTime <= resetAfter(user.uid)) reject('Sign in with your email and password again.', 401, 'REAUTH_REQUIRED');
      allowed(user);
      const row = db.prepare('SELECT * FROM passkey_email_codes WHERE uid=?').get(user.uid);
      if (!row || row.expires <= now() || row.auth_time !== user.authTime || row.flow !== hash(flow)) { if (row && row.expires <= now()) db.prepare('DELETE FROM passkey_email_codes WHERE uid=?').run(user.uid); reject('This code expired. Request a new code.', 400, 'EMAIL_CODE_EXPIRED'); }
      const given = Buffer.from(hash(user.uid + ':' + String(value || '').replace(/\D/g, '').slice(0, 6))), expected = Buffer.from(row.code_hash);
      if (!crypto.timingSafeEqual(given, expected)) {
        const attempts = row.attempts + 1;
        if (attempts >= 5) db.prepare('DELETE FROM passkey_email_codes WHERE uid=?').run(user.uid); else db.prepare('UPDATE passkey_email_codes SET attempts=? WHERE uid=?').run(attempts, user.uid);
        audit(user.uid, 'verification_failed');
        reject(attempts >= 5 ? 'Too many incorrect codes. Request a new code.' : 'Incorrect code. Check the latest email and try again.', 400, attempts >= 5 ? 'EMAIL_CODE_EXPIRED' : 'EMAIL_CODE_INCORRECT');
      }
      return db.transaction(() => {
        if (!db.prepare('DELETE FROM passkey_email_codes WHERE uid=? AND code_hash=?').run(user.uid, row.code_hash).changes) reject('This code was already used. Request a new code.', 400, 'EMAIL_CODE_EXPIRED');
        audit(user.uid, 'email_code_login');
        return { token: issue(user, 'full', 'email') };
      })();
    },
    status(user, token) {
      let row = session(user, token), issued;
      const passwordOnly=allowPasswordOnly(user);
      if(passwordOnly&&!row){
        try{fresh(user);issued=issue(user,'full','password');row=session(user,issued);audit(user.uid,'password_only_login');}
        catch(error){if(error.code!=='REAUTH_REQUIRED')throw error;}
      }
      const enrolled = credentials(user.uid).length > 0;
      const authenticator = false;
      return { ...(issued?{token:issued}:{}), passwordOnly, enrolled, authenticator, passwordEnrollmentAllowed: passwordEnrollmentAllowed(user), enrollmentApproved: Boolean(db.prepare('SELECT 1 FROM passkey_enrollment_grants WHERE uid=? AND expires>?').get(user.uid,now())) || initialEnrollmentAllowed(user), recentPasskey: Boolean(row?.factor === 'passkey' && row.verified_at + 300000 > now()), credentialIds: credentials(user.uid).map(item => item.id), verified: ['full', 'passwordless'].includes(row?.kind) && (['passkey', 'email'].includes(row.factor) || row.factor==='password'&&allowPasswordOnly(user)), factor: row?.factor || null, emailCodeAvailable: user.provider === 'password' && user.emailVerified === true, recovery: false, needsReauthentication: !row && (user.provider === 'passkey' || !Number.isFinite(user.authTime) || user.authTime <= resetAfter(user.uid) || now()/1000-user.authTime > 300), emailVerified: user.emailVerified === true };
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
        return { uid: user.uid, token: issue(user, 'passwordless', 'passkey') };
      })();
    },
    async registrationOptions(user, flow, token, deviceEnrollment = false) {
      if (deviceEnrollment) deviceRegistrationAccess(user); else registrationAccess(user, token);
      const rows = credentials(user.uid);
      if (rows.length >= 10) reject('You can register up to ten passkeys.');
      const options = await generateRegistrationOptions({ rpName: 'HAS-STATION', rpID, userName: user.email || user.uid, userID: crypto.createHash('sha256').update(user.uid).digest(), attestationType: 'none', supportedAlgorithmIDs: [-7, -257], excludeCredentials: rows.map(row => ({ id: row.id, transports: JSON.parse(row.transports) })), authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, timeout: 60000 });
      if (deviceEnrollment) { options.authenticatorSelection.authenticatorAttachment = 'platform'; options.hints = ['client-device']; }
      return { options, requestId: challenge(user, flow, deviceEnrollment ? 'register-device' : 'register', options.challenge) };
    },
    async register(user, flow, token, body, deviceEnrollment = false) {
      const pending = take(user, flow, deviceEnrollment ? 'register-device' : 'register', body.requestId);
      const hadCredentials = credentials(user.uid).length > 0;
      if (deviceEnrollment) deviceRegistrationAccess(user); else registrationAccess(user, token);
      let result;
      try { result = await verifyRegistrationResponse({ response: body.response, expectedChallenge: pending.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }); }
      catch { return failed(user); }
      if (!result.verified || !result.registrationInfo) return failed(user);
      return db.transaction(() => {
        checkEpoch(user, pending);
        // Recheck after await: another browser may have finished first-time enrollment.
        const currentCredentials = credentials(user.uid);
        if (!deviceEnrollment && currentCredentials.length && !hadCredentials) reject('A passkey was already registered during initial setup. Sign in again to add another.', 409, 'PASSKEY_REQUIRED');
        if (deviceEnrollment) deviceRegistrationAccess(user); else registrationAccess(user, token);
        if (credentials(user.uid).length >= 10) reject('You can register up to ten passkeys.');
        const previous = deviceEnrollment ? null : session(user, token);
        const initialEnrollmentAllowedBeforeInsert = !hadCredentials && initialEnrollmentAllowed(user);
        const { credential } = result.registrationInfo;
        if (db.prepare('SELECT 1 FROM passkey_credentials WHERE id=?').get(credential.id)) reject('This passkey is already registered.');
        db.prepare('INSERT INTO passkey_credentials(id,uid,public_key,counter,transports,name,created,last_used) VALUES(?,?,?,?,?,?,?,NULL)').run(credential.id, user.uid, Buffer.from(credential.publicKey), credential.counter, JSON.stringify(credential.transports || []), String(body.name || 'Passkey').trim().slice(0,80) || 'Passkey', now());
        db.prepare('UPDATE passkey_credentials SET device_type=?,backed_up=?,user_verified=1 WHERE id=?').run(result.registrationInfo.credentialDeviceType || 'unknown', result.registrationInfo.credentialBackedUp ? 1 : 0, credential.id);
        if (!hadCredentials && initialEnrollmentAllowedBeforeInsert) audit(user.uid, 'employee_account_first_enrollment');
        if (deviceEnrollment) audit(user.uid, 'password_device_enrollment');
        audit(user.uid, 'passkey_registered');
        db.prepare('UPDATE passkey_enrollment_history SET used_at=? WHERE uid=? AND expires=(SELECT expires FROM passkey_enrollment_grants WHERE uid=?) AND used_at IS NULL').run(now(),user.uid,user.uid);
        db.prepare('DELETE FROM passkey_enrollment_grants WHERE uid=?').run(user.uid);
        return { token: issue(user, user.provider === 'passkey' ? 'passwordless' : 'full', 'passkey', previous), credentialId: credential.id };
      })();
    },
    async authenticationOptions(user, flow) {
      fresh(user); allowed(user);
      const rows = credentials(user.uid);
      if (!rows.length) reject('Create a passkey first.');
      const options = await generateAuthenticationOptions({ rpID, userVerification: 'required', allowCredentials: rows.map(row => ({ id: row.id, transports: JSON.parse(row.transports) })), timeout: 60000 });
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
        return { token: issue(user, user.provider === 'passkey' ? 'passwordless' : 'full', 'passkey') };
      })();
    },
    list(user, token) {
      requireSession(user, token);
      return { credentials: credentials(user.uid).map(({ id, name, created, last_used }) => ({ id, name, created, lastUsed: last_used || null })), authenticator: false };
    },
    remove(user, token, id) {
      requireSession(user, token);
      db.transaction(() => {
        if (credentials(user.uid).length <= 1) reject('Add another passkey or backup security key before removing your last passkey.');
        const removed = db.prepare('DELETE FROM passkey_credentials WHERE id=? AND uid=?').run(String(id || ''), user.uid);
        if (!removed.changes) reject('Passkey not found.', 404);
        // Removing a lost credential also invalidates other signed-in browsers.
        db.prepare('DELETE FROM passkey_sessions WHERE uid=? AND id<>?').run(user.uid, hash(token));
        db.prepare('DELETE FROM passkey_challenges WHERE uid=?').run(user.uid);
        invalidatePending(user.uid);
        audit(user.uid, 'passkey_removed');
      })();
    },
    logout(token) { if (token) db.prepare('DELETE FROM passkey_sessions WHERE id=?').run(hash(token)); },
    deleteAccount(uid, actor) {
      if (!uid || !actor) reject('UID and operator are required.');
      db.transaction(() => {
        for (const table of ['passkey_credentials','passkey_sessions','passkey_challenges','passkey_recovery','passkey_attempts','passkey_totp','passkey_totp_pending','passkey_totp_replay','passkey_enrollment_grants','passkey_accounts','passkey_security_mail']) db.prepare(`DELETE FROM ${table} WHERE uid=?`).run(uid);
        audit(uid, 'employee_account_deleted', actor);
      })();
    },
    reset(uid, actor, reason) {
      if (!uid || !actor || String(reason).trim().length < 10) reject('UID, operator and an identity-verification reason are required.');
      db.transaction(() => {
        for (const table of ['passkey_credentials','passkey_sessions','passkey_challenges','passkey_recovery','passkey_attempts','passkey_totp','passkey_totp_pending','passkey_totp_replay','passkey_enrollment_grants']) db.prepare(`DELETE FROM ${table} WHERE uid=?`).run(uid);
        invalidatePending(uid);
        db.prepare('UPDATE passkey_accounts SET reset_after=? WHERE uid=?').run(Math.floor(now()/1000), uid);
        db.prepare('INSERT OR REPLACE INTO passkey_enrollment_grants VALUES(?,?,?,?)').run(uid,actor,String(reason).slice(0,500),now()+7*86400000);
        db.prepare('INSERT INTO passkey_enrollment_history(uid,actor,reason,authorized_at,expires) VALUES(?,?,?,?,?)').run(uid,actor,String(reason).slice(0,500),now(),now()+7*86400000);
        audit(uid, 'admin_reset: '+String(reason).slice(0,300), actor);
      })();
    },
  };
}
