import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const data = process.env.HAS_DATA_DIR || '/var/lib/has-station';
const destination = path.resolve(process.argv[2] || path.join(process.cwd(), 'output/security-audit-'+new Date().toISOString().replace(/[:.]/g,'-')));
fs.mkdirSync(destination, { recursive: true, mode: 0o700 });
const db = new Database(path.join(data,'passkeys.db'), { readonly: true, fileMustExist: true });
const exists = table => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table));
const tag = uid => digest(String(uid)).slice(0,24);
try {
  const snapshot = db.transaction(() => {
    const events = exists('passkey_security_events') ? db.prepare('SELECT * FROM passkey_security_events ORDER BY id').all() : [];
    let previous='',valid=true;
    for(const event of events) { const expected=digest(JSON.stringify([event.uid,event.action,event.actor,event.at,previous])); if(event.previous_hash!==previous || event.event_hash!==expected) valid=false; previous=event.event_hash; }
    const credentials=db.prepare('SELECT uid,created,last_used,device_type,backed_up,user_verified FROM passkey_credentials ORDER BY uid,created').all().map(({uid,...row})=>({account:tag(uid),...row}));
    const totals={};
    for(const table of ['passkey_credentials','passkey_totp','passkey_recovery','passkey_sessions','passkey_enrollment_grants']) totals[table]=db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n;
    const exceptions=db.prepare('SELECT uid FROM passkey_totp WHERE confirmed=1 AND uid NOT IN (SELECT uid FROM passkey_credentials)').all().map(row=>({account:tag(row.uid),exception:'legacy OTP-only account; migrate to phishing-resistant MFA',owner:'Identity administrator',review:'Weekly until migrated'}));
    const mail=exists('passkey_security_mail')?db.prepare('SELECT id,uid,event,at,status,attempts,next_attempt,message_id,error FROM passkey_security_mail ORDER BY id').all().map(({uid,...row})=>({account:tag(uid),...row})):[];
    const enrollmentHistory=exists('passkey_enrollment_history')?db.prepare('SELECT * FROM passkey_enrollment_history ORDER BY id').all().map(({uid,actor,...row})=>({...row,account:tag(uid),operator:tag(actor)})):[];
    const firstEnrollmentPending=db.prepare('SELECT uid,expires FROM passkey_enrollment_grants WHERE uid NOT IN (SELECT uid FROM passkey_credentials)').all().map(({uid,...row})=>({account:tag(uid),...row}));
    return {events:events.map(({uid,actor,...row})=>({...row,account:tag(uid),operator:tag(actor)})),credentials,totals,exceptions,mail,enrollmentHistory,firstEnrollmentPending,checkpoint:{chainValid:valid,eventCount:events.length,lastHash:previous,lastId:events.at(-1)?.id||null}};
  })();
  fs.writeFileSync(path.join(destination,'security-evidence.json'), JSON.stringify({generatedAt:new Date().toISOString(),scope:'Native HAS login only; not a regulatory certification or full-company audit',policy:{overallHours:8,ordinaryIdleMinutes:30,privilegedIdleMinutes:15,recentPasskeyMinutes:5,phoneNumberRequired:false},...snapshot},null,2),{mode:0o600});
  const manifests=fs.readdirSync(destination).filter(file=>file!=='SHA256SUMS.txt').map(file=>`${digest(fs.readFileSync(path.join(destination,file)))}  ${file}`).join('\n')+'\n';
  fs.writeFileSync(path.join(destination,'SHA256SUMS.txt'),manifests,{mode:0o600});
  console.log(JSON.stringify({destination,chainValid:snapshot.checkpoint.chainValid,events:snapshot.checkpoint.eventCount,legacyOtpOnlyAccounts:snapshot.exceptions.length,undeliveredNotifications:snapshot.mail.filter(row=>row.status!=='sent').length}));
  if(!snapshot.checkpoint.chainValid)process.exitCode=2;
} finally { db.close(); }
