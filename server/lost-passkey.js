import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const normal=value=>String(value||'').trim().toLowerCase();
const fail=(message,status=409)=>{throw Object.assign(Error(message),{status});};

export function createLostPasskeyRecovery({store,employees,passkeys,firebase,key,origin='https://has-station.com',now=Date.now,getClient=()=>require('../migration-runtime/has/server/hasPbbGmail.js').getClient()}){
  if(!Buffer.isBuffer(key)||key.length<32)throw Error('Passkey recovery signing key is unavailable.');
  const completed=passkeys.db;
  completed.exec('CREATE TABLE IF NOT EXISTS passkey_recovery_resets(request_id TEXT PRIMARY KEY,uid TEXT NOT NULL,completed_at TEXT NOT NULL)');
  const stamp=uid=>crypto.createHash('sha256').update(JSON.stringify([
    completed.prepare('SELECT epoch,reset_after FROM passkey_accounts WHERE uid=?').get(uid)||null,
    completed.prepare('SELECT id,counter,created FROM passkey_credentials WHERE uid=? ORDER BY id').all(uid)
  ])).digest('hex');
  const signature=(id,plan)=>crypto.createHmac('sha256',key).update(JSON.stringify([id,plan.uid,plan.employeeId,plan.email,plan.nonce,plan.expires,plan.securityStamp])).digest('base64url');
  const tokenFor=record=>record.id+'.'+signature(record.id,record.passkeyReset);
  const people=()=> (employees.getAll?.()||employees.get()).employees;
  function employeeEid(row){
    const exists=name=>employees.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
    if(exists('employee_account_creation')&&exists('new_access_requests')){
      for(const operation of employees.db.prepare("SELECT intent FROM employee_account_creation WHERE employee_id=? AND status='complete' ORDER BY rowid DESC").all(row.id)){
        const requestId=JSON.parse(operation.intent).requestId;
        const source=requestId&&employees.db.prepare('SELECT data FROM new_access_requests WHERE id=?').get(requestId);
        const request=source&&JSON.parse(source.data);
        if(request&&['approved','completed'].includes(request.status)&&request.fields.eid)return String(request.fields.eid).trim();
      }
    }
    return String(row.code||'').trim();
  }
  async function target(record){
    const f=record.fields,rows=people().filter(row=>!row.mergedInto&&normal(row.loginId)===f.email);
    if(rows.length!==1)fail('The registered email could not be matched to one employee. Administrator assistance is required.');
    const row=rows[0],admins=require('../migration-runtime/has/server/employees').ADMIN_EMAILS;
    if(row.accountDisabled||row.accountStatusPending||admins.has(normal(row.loginId))||normal(row.station)!==normal(f.station)||normal(row.account)!==normal(f.account)||!employeeEid(row)||employeeEid(row)!==f.eid)fail('Email, station, account and EID could not all be verified. Administrator assistance is required.');
    const links=employees.db.prepare('SELECT uid,employee_id FROM employee_accounts').all(),linked=links.filter(link=>(employees.resolveId?.(link.employee_id)||link.employee_id)===row.id);
    if(linked.length!==1||links.some(link=>link.uid===linked[0]?.uid&&(employees.resolveId?.(link.employee_id)||link.employee_id)!==row.id))fail('The employee login link needs administrator assistance.');
    const remote=await firebase.getUser(linked[0].uid);
    if(remote.disabled||!remote.emailVerified||normal(remote.email)!==f.email||!remote.providerData?.some(provider=>provider.providerId==='password')||admins.has(normal(remote.email)))fail('This login needs administrator assistance before passkeys can be reset.');
    return {row,remote};
  }
  async function prepare(record){
    const {row,remote}=await target(record);
    if(store.all().some(other=>other.id!==record.id&&other.passkeyReset?.uid===remote.uid&&other.passkeyReset.state==='awaiting-confirmation'&&other.passkeyReset.expires>now()))fail('A confirmation email is already pending for this account. Check your inbox or ask your administrator.');
    const latest=store.get(record.id);if(latest.passkeyReset||latest.status!=='pending')return;
    latest.passkeyReset={uid:remote.uid,employeeId:row.id,email:normal(remote.email),nonce:crypto.randomBytes(24).toString('base64url'),expires:now()+30*60000,securityStamp:stamp(remote.uid),state:'awaiting-confirmation',nameMatches:normal(row.name).normalize('NFKC').replace(/\s+/g,' ')===normal(latest.fields.name).normalize('NFKC').replace(/\s+/g,' ')};
    latest.automation={status:'email-confirmation'};latest.revision++;latest.updatedAt=new Date(now()).toISOString();
    latest.history.push({action:'details-verified',label:'Email, station, account and EID matched · awaiting registered email confirmation',note:latest.passkeyReset.nameMatches?'Name also matches.':'Name differs; recorded as auxiliary information only.',at:latest.updatedAt});
    store.db.transaction(()=>{store.put(latest);store.queue(latest,'passkey-confirmation');})();
  }
  const finish=id=>store.db.transaction(()=>{
    const latest=store.get(id);if(latest.status==='completed')return;
    latest.status='completed';latest.identityVerification='system-verified';latest.passkeyReset.state='completed';latest.revision++;latest.updatedAt=new Date(now()).toISOString();
    latest.history.push({action:'complete',label:'Registered email confirmed · old passkeys and sessions revoked · new passkey setup authorized',at:latest.updatedAt});
    store.put(latest);store.queue(latest,'passkey-reset-completed');
  })();
  async function confirm(token){
    if(typeof token!=='string'||!/^[-a-f0-9]{36}\.[A-Za-z0-9_-]{43}$/i.test(token))fail('This confirmation link is invalid. Submit a new recovery request.',400);
    const [id,signatureValue]=token.split('.'),record=store.get(id),plan=record.passkeyReset;
    if(!plan)fail('This confirmation link is invalid.',400);
    if(!crypto.timingSafeEqual(Buffer.from(signatureValue),Buffer.from(signature(id,plan))))fail('This confirmation link is invalid.',400);
    const done=completed.prepare('SELECT uid FROM passkey_recovery_resets WHERE request_id=?').get(id);
    if(done){if(done.uid!==plan.uid)fail('The recovery account changed.');finish(id);return {reset:true};}
    if(plan.state!=='awaiting-confirmation'||record.status!=='pending'||plan.expires<=now())fail('This confirmation link has expired or was closed. Submit a new recovery request.',410);
    const {row,remote}=await target(record);
    if(remote.uid!==plan.uid||row.id!==plan.employeeId||stamp(plan.uid)!==plan.securityStamp)fail('Account security settings changed. Submit a new recovery request.');
    await firebase.revokeRefreshTokens(plan.uid);
    completed.transaction(()=>{
      if(completed.prepare('SELECT 1 FROM passkey_recovery_resets WHERE request_id=?').get(id))return;
      const latest=store.get(id);
      if(latest.status!=='pending'||latest.passkeyReset?.state!=='awaiting-confirmation'||plan.expires<=now()||stamp(plan.uid)!==plan.securityStamp)fail('The recovery request or account security settings changed. Submit a new request.');
      passkeys.reset(plan.uid,'system:registered-email-recovery','Registered email confirmed; email, station, account and EID matched. Reference '+record.reference);
      completed.prepare('INSERT INTO passkey_recovery_resets VALUES(?,?,?)').run(id,plan.uid,new Date(now()).toISOString());
    }).immediate();
    finish(id);return {reset:true};
  }
  async function send(job,record){
    const plan=record.passkeyReset;
    if(job.kind==='passkey-confirmation'){
      if(plan.state!=='awaiting-confirmation'||plan.expires<=now())return 'obsolete';
      const {remote}=await target(record);if(remote.uid!==plan.uid)fail('The employee login changed.');
    }
    const {gmail,userId,sender}=getClient(),messageId=`<passkey-recovery-${job.id}@has-station.com>`;
    if(job.attempts>1){const prior=await gmail.users.messages.list({userId,q:'in:sent rfc822msgid:'+messageId,maxResults:1});if(prior.data?.messages?.[0]?.id)return prior.data.messages[0].id;}
    const confirmation=job.kind==='passkey-confirmation';
    const text=confirmation?`Confirm your HAS-Station passkey reset:\n${origin}/cant-login#passkey-reset=${tokenFor(record)}\n\nThis link expires in 30 minutes. Open it and select Reset passkeys. Your old passkeys and signed-in sessions will be revoked. Then sign in with your existing password and create a new passkey. Your password and employee records will be retained.\n\nIf you did not request this, ignore this email. No passkeys have been reset.\nReference: ${record.reference}`:`Your HAS-Station passkeys have been reset. Sign in with your existing password and create a new passkey:\n${origin}/has-login.html\n\nOld passkeys and sessions have been revoked. Your employee records have been retained. If you did not authorize this, contact admin@has-station.com immediately.\nReference: ${record.reference}`;
    const raw=[`From: HAS-Station <${sender}>`,`To: ${plan.email}`,'Reply-To: admin@has-station.com',`Subject: ${confirmation?'Confirm your HAS-Station passkey reset':'HAS-Station passkeys reset'}`,`Message-ID: ${messageId}`,'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(text).toString('base64')].join('\r\n');
    const branded=require('../migration-runtime/has/server/emailTemplate').brandMime(raw,{category:'HAS-STATION / ACCOUNT RECOVERY',title:confirmation?'Confirm your passkey reset':'Your passkeys have been reset',button:confirmation?'Review passkey reset':'Sign in to HAS-STATION',replyNotice:'Need assistance? Reply to this email.'});
    const result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(branded).toString('base64url')}},{timeout:30000,retry:false});
    if(!result.data?.id)throw Error('Mail delivery was not acknowledged');return result.data.id;
  }
  function expire(){
    for(const record of store.all())if(record.passkeyReset?.state==='awaiting-confirmation'){
      if(completed.prepare('SELECT 1 FROM passkey_recovery_resets WHERE request_id=?').get(record.id)){finish(record.id);continue;}
      if(record.passkeyReset.expires>now())continue;
      record.passkeyReset.state='expired';record.automation={status:'manual',reason:'Email confirmation expired. Submit a new request or ask the administrator for assistance.'};record.revision++;store.put(record);
    }
  }
  return {prepare,confirm,send,expire};
}

export function registerPasskeyRecoveryConfirmation(app,{recovery,rateLimit,origin='https://has-station.com'}){
  app.post('/login-support-api/passkey-confirm',rateLimit({windowMs:15*60000,limit:20,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{
    res.set('Cache-Control','no-store');
    if(req.get('Origin')!==origin||req.get('Sec-Fetch-Site')==='cross-site')return res.status(403).json({error:'Please open the confirmation link on HAS-Station.'});
    try{res.json(await recovery.confirm(req.body?.token));}
    catch(error){res.status(error.status||503).json({error:error.status?error.message:'Unable to finish the passkey reset. Try this link again.'});}
  });
}
