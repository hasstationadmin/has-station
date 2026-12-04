const crypto=require('node:crypto');
const template=require('./emailTemplate');
// Hallmark mailboxes are protected by Mimecast, whose link isolation does not open on phones.
// Their Welcome Emails carry a setup code typed at has-station.com/setup instead of a link.
const CODE_DOMAINS=['hallmark-aviation.com'];
const ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ23456789',VALID_MS=14*86400000,MAX_ATTEMPTS=8;
const normal=value=>String(value||'').trim().toLowerCase();
const clean=value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const digest=(email,code)=>crypto.createHash('sha256').update(normal(email)+':'+clean(code)).digest();
const usesSetupCode=email=>CODE_DOMAINS.includes(normal(email).split('@').pop());
let db;
function use(database){
 db=database;
 db.exec('CREATE TABLE IF NOT EXISTS account_setup_codes(email TEXT PRIMARY KEY,code_hash TEXT NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL)');
}
// A new code replaces any earlier one for the same email.
function issue(email,now=Date.now()){
 if(!db)throw Error('Setup codes are unavailable.');
 const code=Array.from({length:8},()=>ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
 db.prepare('INSERT OR REPLACE INTO account_setup_codes(email,code_hash,expires,attempts,created_at) VALUES(?,?,?,0,?)').run(normal(email),digest(email,code).toString('hex'),now+VALID_MS,new Date(now).toISOString());
 return code.slice(0,4)+'-'+code.slice(4);
}
function check(email,code,now=Date.now()){
 if(!db)throw Error('Setup codes are unavailable.');
 const row=db.prepare('SELECT code_hash,expires,attempts FROM account_setup_codes WHERE email=?').get(normal(email));
 if(!row||row.expires<now||row.attempts>=MAX_ATTEMPTS)return false;
 if(clean(code).length===8&&crypto.timingSafeEqual(Buffer.from(row.code_hash,'hex'),digest(email,code)))return true;
 db.prepare('UPDATE account_setup_codes SET attempts=attempts+1 WHERE email=?').run(normal(email));
 return false;
}
// No clickable links: the reader types the address, so the email security gateway never handles it.
function renderSetupCodeEmail({name,email,station,account,code,title='Your account is ready'}){
 const where=station?`\nStation: ${station}${account?' / '+account:''}`:'';
 const body=`Login email: ${email}${where}\n\n1. Open Safari or Chrome and type this address yourself: has-station.com/setup\n(Your company's email security can block links in emails on phones, so please type the address instead of tapping it.)\n2. Enter your login email and the setup code below. This verifies your email.\n3. Set your own password.\n4. Sign in at has-station.com with your email and new password, then create a passkey using Face ID, fingerprint, Windows Hello, device PIN, or a security key on a device you control.\n\n__SETUP_CODE__\n\nThe setup code works for 14 days. If it expires, open has-station.com, choose Can't Login? and request a new Welcome Email.`;
 const text=`Hi ${name||'there'},\n\nYour HAS-Station account is ready.\n\n${body.replace('__SETUP_CODE__','Setup code: '+code)}`;
 const box='<table role="presentation" cellspacing="0" style="margin:6px 0 22px;border:1px solid #cfe0f7;border-radius:14px;background:#f3f8ff"><tr><td style="padding:16px 24px"><div style="color:#6b84a6;font-size:11px;font-weight:bold;letter-spacing:1.5px">SETUP CODE</div><div style="margin-top:6px;color:#103660;font:bold 30px/1.2 Consolas,Menlo,monospace;letter-spacing:4px">'+template.esc(code)+'</div></td></tr></table>';
 const html=template.render({category:'HAS-STATION / WELCOME',title,greeting:'Hi '+(name||'there')+',',intro:'Welcome to HAS-Station. Use the setup code below to verify your email and set your own password.',text:body}).replace(/<p[^>]*>__SETUP_CODE__<\/p>/,box).replace('<br>Do not reply to this email.','');
 return {text,html};
}
module.exports={use,issue,check,usesSetupCode,renderSetupCodeEmail};
