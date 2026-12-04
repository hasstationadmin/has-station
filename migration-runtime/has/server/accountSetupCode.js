const crypto=require('node:crypto');
const template=require('./emailTemplate');
// Hallmark mailboxes are protected by Mimecast, whose link isolation does not open on phones.
// Their Welcome Emails carry a setup code typed at has-station.com/setup instead of a link.
const CODE_DOMAINS=['hallmark-aviation.com'];
const ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ23456789',VALID_MS=14*86400000;
const normal=value=>String(value||'').trim().toLowerCase();
const clean=value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
// The code alone identifies the account (31^8 combinations; guessing is limited per IP by the API).
const digest=code=>crypto.createHash('sha256').update('has-setup:'+clean(code)).digest('hex');
const usesSetupCode=email=>CODE_DOMAINS.includes(normal(email).split('@').pop());
let db;
function use(database){
 db=database;
 db.exec('CREATE TABLE IF NOT EXISTS account_setup_codes(email TEXT PRIMARY KEY,code_hash TEXT NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);CREATE UNIQUE INDEX IF NOT EXISTS account_setup_code_hash ON account_setup_codes(code_hash)');
}
// A new code replaces any earlier one for the same email.
function issue(email,now=Date.now()){
 if(!db)throw Error('Setup codes are unavailable.');
 for(;;){
  const code=Array.from({length:8},()=>ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  if(db.prepare('SELECT 1 FROM account_setup_codes WHERE code_hash=? AND email<>?').get(digest(code),normal(email)))continue;
  db.prepare('INSERT OR REPLACE INTO account_setup_codes(email,code_hash,expires,attempts,created_at) VALUES(?,?,?,0,?)').run(normal(email),digest(code),now+VALID_MS,new Date(now).toISOString());
  return code.slice(0,4)+'-'+code.slice(4);
 }
}
// Returns the account email for a valid, unexpired code.
function find(code,now=Date.now()){
 if(!db)throw Error('Setup codes are unavailable.');
 if(clean(code).length!==8)return null;
 const row=db.prepare('SELECT email,expires FROM account_setup_codes WHERE code_hash=?').get(digest(code));
 return row&&row.expires>=now?row.email:null;
}
// No clickable links: the reader types the address, so the email security gateway never handles it.
function renderSetupCodeEmail({name,email,station,account,code,title='Your account is ready'}){
 const where=station?`\nStation: ${station}${account?' / '+account:''}`:'';
 const body=`Login email: ${email}${where}\n\n1. Type has-station.com/setup into Safari, Chrome or any other browser.\n2. Enter the setup code below and choose your password.\n3. Sign in with your login email and new password.\n\n__SETUP_CODE__\n\nPlease type the address rather than tapping it: your company's email security can block links on phones. The code works for 14 days; if it expires, use Can't Login? on the sign-in page.`;
 const text=`Hi ${name||'there'},\n\nYour HAS-Station account is ready.\n\n${body.replace('__SETUP_CODE__','Setup code: '+code)}`;
 const box='<table role="presentation" cellspacing="0" style="margin:6px 0 22px;border:1px solid #cfe0f7;border-radius:14px;background:#f3f8ff"><tr><td style="padding:16px 24px"><div style="color:#6b84a6;font-size:11px;font-weight:bold;letter-spacing:1.5px">SETUP CODE</div><div style="margin-top:6px;color:#103660;font:bold 30px/1.2 Consolas,Menlo,monospace;letter-spacing:4px">'+template.esc(code)+'</div></td></tr></table>';
 const html=template.render({category:'HAS-STATION / WELCOME',title,greeting:'Hi '+(name||'there')+',',intro:'Welcome to HAS-Station. Set up your account in three steps with the code below.',text:body}).replace(/<p[^>]*>__SETUP_CODE__<\/p>/,box).replace('has-station.com/setup','<span style="color:#ea580c;font-weight:bold">has-station.com/setup</span>').replace('<br>Do not reply to this email.','');
 return {text,html};
}
module.exports={use,issue,find,usesSetupCode,renderSetupCodeEmail};
