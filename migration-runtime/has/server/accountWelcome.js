const crypto=require('node:crypto');
const template=require('./emailTemplate');
const {accountSetupLink}=require('./accountSetupLink');
function renderAccountWelcome(message,origin='https://has-station.com'){
  if(message.setupCode)return require('./accountSetupCode').renderSetupCodeEmail({name:message.name,email:message.to,station:message.station,account:message.account,code:message.setupCode,expires:message.setupCodeExpires});
  const body=`Website: ${origin}/has-login.html\nLogin email: ${message.to}\nStation: ${message.station}${message.account?' / '+message.account:''}\n\n1. Click Verify email & set password below. It verifies your email and opens the password setup page; if your email is already verified, it goes straight to password setup.\n2. Set your own password.\n3. Open the website above and sign in with your email and new password.\n4. Create a passkey using Face ID, fingerprint, Windows Hello, device PIN, or a security key on a device you control.\n\nIf the link expires, open Can’t Login? on the sign-in page to request a fresh link.`;
  const supportNote="Can't Login ?";
  const text=`Hi ${message.name},\n\nYour HAS-Station account is ready.\n\n${body}\n\nVerify email & set password: ${message.verificationEntryLink||message.verificationLink}\n\n${supportNote}: ${origin}/cant-login`;
  const html=template.render({category:'HAS-STATION / WELCOME',title:'Your account is ready',greeting:'Hi '+message.name+',',intro:'Welcome to HAS-Station. Verify your email, set your own password, then sign in.',text:body,url:message.verificationEntryLink||message.verificationLink,button:'Verify email & set password'}).replace('<p style="font-size:12px;line-height:1.6;color:#8a9cb3">','<p style="margin:16px 0;color:#dc2626;font-size:14px;font-weight:bold;line-height:1.6"><a href="'+template.esc(origin+'/cant-login')+'" style="color:inherit;text-decoration:underline">'+template.esc(supportNote)+'</a></p><p style="font-size:12px;line-height:1.6;color:#8a9cb3">').replace('<br>Do not reply to this email.','');
  return {text,html};
}
function createAccountWelcome({db,directory,key,send,deleteLoginCredentials,onChange,failureGetClient,origin='https://has-station.com',now=Date.now,intervalMs=30000}){
 if(!Buffer.isBuffer(key)||key.length!==32)throw Error('Welcome mail encryption key is unavailable.');
 db.exec(`CREATE TABLE IF NOT EXISTS account_welcome_mail(operation_id TEXT PRIMARY KEY,request_id TEXT NOT NULL DEFAULT '',uid TEXT NOT NULL,email TEXT NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'prepared',attempts INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL DEFAULT 0,message_id TEXT,sent_at TEXT,error TEXT,lease_until INTEGER NOT NULL DEFAULT 0);
 CREATE UNIQUE INDEX IF NOT EXISTS account_welcome_request ON account_welcome_mail(request_id) WHERE request_id<>'';`);
 const seal=data=>{const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv),body=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()]);return [iv,cipher.getAuthTag(),body].map(b=>b.toString('base64url')).join('.');};
 const open=value=>{const [iv,tag,body]=value.split('.').map(s=>Buffer.from(s,'base64url')),cipher=crypto.createDecipheriv('aes-256-gcm',key,iv);cipher.setAuthTag(tag);return JSON.parse(Buffer.concat([cipher.update(body),cipher.final()]).toString('utf8'));};
 const rollback=require('./accountWelcomeRollback').createWelcomeRollback({db,directory,deleteLoginCredentials,onChange,redactPayload:value=>{const {password,...safe}=open(value);return seal(safe);}});
 const failures=require('./accountWelcomeFailure').createWelcomeFailure({db,open,now,...(failureGetClient?{getClient:failureGetClient}:{}),rollback:rollback.rollback,rollbackState:rollback.state});
 let running=false,closed=false;
 function prepare(operation,body,{reusePassword=false}={}){
  rollback.capture(operation,body);
  const prior=db.prepare('SELECT status FROM account_welcome_mail WHERE operation_id=?').get(operation.operation_id);
  if(prior){if(!reusePassword&&operation.status==='prepared'&&prior.status==='prepared')db.prepare('UPDATE account_welcome_mail SET payload=? WHERE operation_id=?').run(seal({name:String(body.name||'').trim(),station:body.station,account:body.account}),operation.operation_id);return;}
  // A linked legacy operation may have a different original password; never email a retry password.
  if(operation.status==='linked'||operation.status==='complete')return;
  const requestId=body.requestId||'';
  if(requestId){const row=db.prepare('SELECT data FROM new_access_requests WHERE id=?').get(requestId),r=row&&JSON.parse(row.data);if(!r||!['pending','approved','completed'].includes(r.status)||String(r.fields.email).trim().toLowerCase()!==operation.email||r.fields.station!==body.station||r.fields.account!==body.account)throw Object.assign(Error('The request no longer matches this account. Refresh before creating it.'),{status:409});}
  db.prepare('INSERT INTO account_welcome_mail(operation_id,request_id,uid,email,payload) VALUES(?,?,?,?,?)').run(operation.operation_id,requestId,operation.uid,operation.email,seal({name:String(body.name||'').trim(),station:body.station,account:body.account}));
 }
 function activate(id){db.prepare("UPDATE account_welcome_mail SET status='queued',next_attempt=0 WHERE operation_id=? AND status='prepared'").run(id);}
 async function deliver(message){
  if(send)return send(message);
  const {gmail,userId,sender}=require('./hasPbbGmail').getClient();
  const {text,html}=renderAccountWelcome(message,origin);
  const boundary='has_welcome_'+message.operationId;
  const raw=[`From: HAS-STATION <${sender}>`,`To: ${message.to}`,'Subject: Your HAS-Station account is ready',`Message-ID: <has-welcome-${message.operationId}@has-station.com>`,'MIME-Version: 1.0',`Content-Type: multipart/alternative; boundary="${boundary}"`,'','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(text).toString('base64'),'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(html).toString('base64'),'--'+boundary+'--'].join('\r\n');
  const result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});return result.data.id;
 }
 async function flush(){if(running||closed)return;running=true;try{
  db.prepare("UPDATE account_welcome_mail SET status='queued',next_attempt=0 WHERE status='prepared' AND EXISTS(SELECT 1 FROM employee_account_creation c WHERE c.operation_id=account_welcome_mail.operation_id AND c.status IN ('complete','awaiting_welcome'))").run();
  const rows=db.prepare("SELECT * FROM account_welcome_mail WHERE status IN ('queued','retry','sending') AND next_attempt<=? AND lease_until<? ORDER BY next_attempt LIMIT 10").all(now(),now());
  for(const row of rows){if(closed)return;
   if(!db.prepare('UPDATE account_welcome_mail SET status=?,lease_until=? WHERE operation_id=? AND lease_until<?').run('sending',now()+120000,row.operation_id,now()).changes)continue;
   try{
    const operation=db.prepare('SELECT status FROM employee_account_creation WHERE operation_id=?').get(row.operation_id),user=await directory.get(row.uid);
    if(!['complete','awaiting_welcome'].includes(operation?.status)||!user||(user.disabled&&operation.status!=='awaiting_welcome')||String(user.email).toLowerCase()!==row.email){db.prepare("UPDATE account_welcome_mail SET status='cancelled',lease_until=0,error='Account is unavailable' WHERE operation_id=?").run(row.operation_id);continue;}
    const {password:discardedPassword,...payload}=open(row.payload),passwordSetupLink=await directory.passwordResetLink(row.email,{url:origin+'/has-login.html'}),verificationLink=await directory.verificationLink(row.email,{url:origin+'/verify-email.html'}),verificationEntryLink=accountSetupLink(verificationLink,passwordSetupLink,origin),codes=require('./accountSetupCode'),setupCode=codes.usesSetupCode(row.email)?(codes.use(db),codes.issue(row.email,{accountCreated:user.createdAt})):'',setupCodeExpires=setupCode?codes.expiresAt(row.email):null;
    let id;
    try{id=await deliver({...payload,to:row.email,operationId:row.operation_id,verificationLink,passwordSetupLink,verificationEntryLink,setupCode,setupCodeExpires});if(!id)throw Error('No delivery acknowledgement');}
    catch(error){failures.record(row.operation_id,'send-error','The mail service did not acknowledge the welcome email.');await rollback.rollback(row.operation_id);throw error;}
    db.prepare("UPDATE account_welcome_mail SET status='sent',message_id=?,sent_at=?,attempts=attempts+1,lease_until=0,error=NULL WHERE operation_id=?").run(String(id),new Date(now()).toISOString(),row.operation_id);
   }catch{if(rollback.state(row.operation_id))continue;db.prepare("UPDATE account_welcome_mail SET status='retry',attempts=attempts+1,next_attempt=?,lease_until=0,error='Welcome email delivery pending' WHERE operation_id=?").run(now()+Math.min(3600000,30000*2**Math.min(row.attempts,7)),row.operation_id);}
  }
  for(const pending of db.prepare("SELECT operation_id FROM employee_account_creation WHERE status='awaiting_welcome' AND EXISTS(SELECT 1 FROM account_welcome_mail w WHERE w.operation_id=employee_account_creation.operation_id AND w.status='sent')").all()){
   const operation=db.prepare('SELECT * FROM employee_account_creation WHERE operation_id=?').get(pending.operation_id);
   const user=await directory.get(operation.uid);if(!user||String(user.email).toLowerCase()!==operation.email)continue;
   await directory.setDisabled(operation.uid,false);
   db.prepare("UPDATE employee_account_creation SET status='complete',updated_at=? WHERE operation_id=? AND status='awaiting_welcome'").run(new Date(now()).toISOString(),operation.operation_id);
  }
  for(const pending of db.prepare("SELECT operation_id FROM account_welcome_rollback WHERE status='pending'").all())await rollback.rollback(pending.operation_id);
  try{await failures.tick();}catch(error){console.error('Welcome delivery monitor:',String(error.message).slice(0,200));}
 }finally{running=false;}}
 function summary(requestId,{includePassword=false}={}){const row=db.prepare('SELECT email,status,sent_at,payload FROM account_welcome_mail WHERE request_id=?').get(requestId);if(!row)return null;return {email:row.email,status:row.status,sentAt:row.sent_at,passwordSetupRequired:true};}
 const timer=intervalMs>0?setInterval(()=>void flush().catch(()=>{}),intervalMs):null;timer?.unref();
 const status=id=>{const row=db.prepare('SELECT email,status,sent_at AS sentAt FROM account_welcome_mail WHERE operation_id=?').get(id);return row||null;};
 return {prepare,activate,flush,summary,status,rollback:rollback.rollback,close(){closed=true;if(timer)clearInterval(timer);}};
}
module.exports={createAccountWelcome,renderAccountWelcome};
