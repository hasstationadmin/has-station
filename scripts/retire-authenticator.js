// Explicit owner-authorized cutover. Dry run is read-only. Run execute during the release stop window.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createPasskeyStore } from '../server/passkey-store.js';
const [actor, reason, flag, firstEmail] = process.argv.slice(2);
if (!actor || !reason || reason.length < 10 || !['--dry-run','--owner-authorized-migration'].includes(flag)) throw Error('Usage: node scripts/retire-authenticator.js OPERATOR "Actual owner authorization and ticket" --dry-run|--owner-authorized-migration [additional authorized first-enrollment email]');
const data=process.env.HAS_DATA_DIR || '/var/lib/has-station';
const db=new Database(path.join(data,'passkeys.db'),{readonly:true,fileMustExist:true});
const known=new Set();
for(const table of ['passkey_totp','passkey_totp_pending']) if(db.prepare("SELECT 1 FROM sqlite_master WHERE name=?").get(table)) for(const row of db.prepare(`SELECT uid FROM ${table}`).all())known.add(row.uid);
let legacy;
const legacyFile=path.join(data,'authentication.db');
if(fs.existsSync(legacyFile)) {
  legacy=new Database(legacyFile,{readonly:flag==='--dry-run',fileMustExist:true});
  if(legacy.prepare("SELECT 1 FROM sqlite_master WHERE name='mfa_enrollments'").get())for(const row of legacy.prepare('SELECT uid FROM mfa_enrollments WHERE enabled=1').all())known.add(row.uid);
}
const passkeyAccounts=new Set(db.prepare('SELECT DISTINCT uid FROM passkey_credentials').all().map(row=>row.uid));db.close();
console.log(JSON.stringify({mode:flag,authenticatorAccounts:known.size,withPasskey:[...known].filter(uid=>passkeyAccounts.has(uid)).length,firstPasskeyCandidates:[...known].filter(uid=>!passkeyAccounts.has(uid)).length}));
if(flag==='--dry-run'){legacy?.close();process.exit(0);}
initializeApp({credential:applicationDefault(),projectId:'has-station'});
const firebase=getAuth();
if(firstEmail)known.add((await firebase.getUserByEmail(firstEmail)).uid);
const store=createPasskeyStore({filename:path.join(data,'passkeys.db'),origin:process.env.PUBLIC_ORIGIN||'https://has-station.com'});
const results=[];
try {
  for(const uid of known) {
    const account=await firebase.getUser(uid).catch(()=>null);
    const hasPasskey=Boolean(store.db.prepare('SELECT 1 FROM passkey_credentials WHERE uid=?').get(uid));
    if(!hasPasskey && account && !account.disabled && account.emailVerified)store.authorizeEnrollment(uid,actor,reason);
    store.recordSecurityEvent(uid,'authenticator_retired',actor);
    results.push({account:crypto.createHash('sha256').update(uid).digest('hex').slice(0,24),hasPasskey,firstEnrollmentApproved:!hasPasskey && Boolean(account && !account.disabled && account.emailVerified)});
  }
  store.db.transaction(()=>{
    for(const table of ['passkey_totp','passkey_totp_pending','passkey_totp_replay'])store.db.prepare(`DELETE FROM ${table}`).run();
    store.db.prepare("DELETE FROM passkey_sessions WHERE factor<>'passkey'").run();
  })();
  if(legacy?.prepare("SELECT 1 FROM sqlite_master WHERE name='mfa_enrollments'").get())legacy.prepare('DELETE FROM mfa_enrollments').run();
  console.log(JSON.stringify({completed:true,accounts:results,identityProofingClaimed:false,existingPasskeysPreserved:true}));
} finally {store.close();legacy?.close();}
