import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const normal = value => String(value || '').trim().toLowerCase();
const validEmail = value => value.length <= 254 && /^[^\s<>@\r\n]+@[^\s<>@\r\n]+\.[^\s<>@\r\n]+$/.test(value);
const fail = (message, status = 400) => { throw Object.assign(Error(message), { status }); };
const issues = { 'verification-expired': 'Email verification link expired', 'email-access': 'Cannot access registered email', 'lost-passkey': 'Lost passkey', 'passkey-rebuild': 'Passkey recovery failed — recreate login', other: 'Other login issue' };

export function createRecoveryMailer({ firebase, origin = 'https://has-station.com', getClient = () => require('../migration-runtime/has/server/hasPbbGmail.js').getClient() }) {
  return async (job, record) => {
    const { gmail, userId, sender } = getClient();
    const messageId = `<account-recovery-${job.id}@has-station.com>`;
    if (job.attempts > 1) {
      const previous = await gmail.users.messages.list({ userId, q: 'in:sent rfc822msgid:' + messageId, maxResults: 1 });
      if (previous.data?.messages?.[0]?.id) return previous.data.messages[0].id;
    }
    const fields = record.fields, change = record.emailChange;
    let to = 'admin@has-station.com', replyTo = fields.email;
    let subject = `Account Recovery Request | ${record.reference} | ${fields.station} / ${fields.account}`;
    let title='Account Recovery Request',url=origin+'/has-form?request='+encodeURIComponent(record.id),button='Review request';
    let text = [`Account Recovery Request: ${record.reference}`, `Status: ${record.status}`, `System check: ${record.emailChange?.sync?.error || record.rebuild?.error || record.automation?.reason || record.automation?.status || 'Administrator identity verification required'}`, `Request type: ${fields.issue}`, `Full name: ${fields.name}`, `EID: ${fields.eid}`, `Station: ${fields.station}`, `Account: ${fields.account}`, `Contact email: ${fields.email}`, `Registered email: ${fields.registeredEmail || 'Not provided'}`, '', 'Reason:', fields.reason, '', `Review: ${origin}/has-form?request=${encodeURIComponent(record.id)}`].join('\n');
    if (job.kind === 'verification') {
      const current = await firebase.getUser(change.uid);
      if (normal(current.email) !== change.oldEmail) fail('Login email changed before verification mail could be sent.', 409);
      const link = await firebase.generateVerifyAndChangeEmailLink(change.oldEmail, change.newEmail, { url: origin + '/has-login.html' });
      to = change.newEmail; replyTo = 'admin@has-station.com'; subject = `Verify your new HAS-Station login email | ${record.reference}`;
      title='Verify your new login email';url=link;button='Verify new email';
      text = `Your HAS-Station administrator has approved a login email change.\n\nVerify this new email address to replace your previous login email:\n${link}\n\nYour existing account and employee records will be retained. Until you verify, your previous login email remains in place.\n\nIf you did not request this change, do not use this link; contact admin@has-station.com.\nReference: ${record.reference}`;
    } else if (job.kind === 'closed') {
      if(!record.closure)fail('The case closure details are unavailable.',409);
      to=fields.email;replyTo='admin@has-station.com';subject=`HAS-Station account recovery case closed | ${record.reference}`;title='Account recovery case closed';url=origin+'/has-login.html';button='Sign in to HAS-STATION';
      const closedAt=new Date(record.closure.at).toLocaleString('en-US',{timeZone:'America/Los_Angeles',dateStyle:'medium',timeStyle:'short'})+' PT';
      text=`Your account recovery case (${record.reference}) has been closed by the administrator.\n\nStation / Account: ${fields.station} / ${fields.account}\nClosed: ${closedAt}\n\nResolution:\n${record.closure.note}\n\nIf you still need assistance, reply to this email and include your case reference.\nSign in: ${origin}/has-login.html\nHAS-Station`;
    } else if (job.kind === 'decision') {
      to = fields.email; replyTo = 'admin@has-station.com'; subject = `HAS-Station account recovery ${record.status} | ${record.reference}`;
      title='Account recovery '+record.status;url=origin+'/has-login.html';button='Sign in to HAS-STATION';
      text = `Your account recovery request (${record.reference}) has been ${record.status}.\n\nAdministrator response:\n${record.approvals.at(-1)?.note || ''}\n\nIf you need further assistance, reply to this email.\nHAS-Station`;
    } else if (job.kind === 'completed') {
      to = change.newEmail; replyTo = 'admin@has-station.com'; subject = `HAS-Station login email updated | ${record.reference}`;
      title='Login email updated';url=origin+'/has-login.html';button='Sign in to HAS-STATION';
      text = `Your new email address has been verified and is now your HAS-Station login email.\n\nLogin email: ${change.newEmail}\nSign in: ${origin}/has-login.html\n\nYour existing account and employee records have been retained.\nReference: ${record.reference}`;
    }
    const encodedText = Buffer.from(text).toString('base64').match(/.{1,76}/g).join('\r\n');
    const raw = [`From: HAS-Station <${sender}>`, `To: ${to}`, `Reply-To: ${replyTo}`, `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`, `Message-ID: ${messageId}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', encodedText].join('\r\n');
    const branded=require('../migration-runtime/has/server/emailTemplate').brandMime(raw,{category:'HAS-STATION / ACCOUNT RECOVERY',title,url,button,greeting:job.kind==='submitted'?'':`Hi ${fields.name},`,replyNotice:'Need assistance? Reply to this email.'});
    const result = await gmail.users.messages.send({ userId, requestBody: { raw: Buffer.from(branded).toString('base64url') } }, { timeout: 30000, retry: false });
    if (!result.data?.id) throw Error('Mail delivery was not acknowledged');
    return result.data.id;
  };
}

export function createRecoveryStore({ db, now = Date.now, isAdmin }) {
  db.exec(`CREATE TABLE IF NOT EXISTS account_recovery_requests(id TEXT PRIMARY KEY,data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS account_recovery_mail(id TEXT PRIMARY KEY,request_id TEXT NOT NULL,kind TEXT NOT NULL,status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL DEFAULT 0,message_id TEXT);`);
  if(!db.prepare('PRAGMA table_info(account_recovery_mail)').all().some(column=>column.name==='payload'))db.exec('ALTER TABLE account_recovery_mail ADD COLUMN payload TEXT');
  const put = record => { db.prepare('INSERT OR REPLACE INTO account_recovery_requests VALUES(?,?)').run(record.id, JSON.stringify(record)); return record; };
  const get = id => { const row = db.prepare('SELECT data FROM account_recovery_requests WHERE id=?').get(id); if (!row) fail('Request not found.', 404); return JSON.parse(row.data); };
  const all = () => db.prepare('SELECT data FROM account_recovery_requests').all().map(row => JSON.parse(row.data));
  const queue = (record, kind, suffix = kind) => db.prepare("INSERT OR IGNORE INTO account_recovery_mail(id,request_id,kind,status,payload) VALUES(?,?,?,'pending',?)").run(record.id + '-' + suffix, record.id, kind,kind==='closed'?JSON.stringify({id:record.id,reference:record.reference,fields:record.fields,status:record.status,closure:record.closure}):null);
  const checkAdmin = user => { if (!user || user.previewEmployeeId || !isAdmin(user)) fail('Only the system administrator can review account recovery requests.', 403); };
  const canClose=record=>record.status==='pending'&&record.automation?.status!=='checking'&&!record.rebuild&&!record.emailChange&&!record.passkeyReset;
  const view = (record, user, profile) => ({ ...record, viewerId: profile?.id || user.uid, canReview: record.passkeyReset?.state==='awaiting-confirmation' ? false : record.rebuild?.state === 'failed' || record.status === 'pending' && record.automation?.status !== 'checking' && !record.rebuild?.oldDeleted, canRetryRebuild: record.rebuild?.state==='failed'&&(!record.rebuild.automatic||(record.rebuild.oldDeleted||record.rebuild.deletionStartedAt)), canClose:canClose(record),canReopen:record.status==='completed'&&!!record.closure,canDelete: false, canComplete: false, needsRevision: false, canRetryEmailSync: record.emailChange?.state === 'awaiting-verification' && record.emailChange.sync?.status === 'failed', canResendVerification: record.emailChange?.state === 'awaiting-verification' && !record.emailChange.verificationConfirmedAt });
  return { db, get, all, put, queue, checkAdmin,
    reopen:db.transaction((user,id,body,profile)=>{
      checkAdmin(user);const record=get(id);
      if(body.revision!==record.revision||record.status!=='completed'||!record.closure)fail('Only a manually closed case can be reopened. Refresh its current status.',409);
      const at=new Date(now()).toISOString();record.status='pending';delete record.closure;record.revision++;record.updatedAt=at;
      record.automation={status:'manual',reason:'Case reopened for administrator review.',at};
      record.history.push({employeeId:profile?.id||user.uid,actorUid:user.uid,name:profile?.name||user.email,position:'System Admin',action:'reopen',label:'Case reopened',note:'Reopened for further review.',at});put(record);return view(record,user,profile);
    }),
    close:db.transaction((user,id,body,profile)=>{
      checkAdmin(user);const record=get(id);
      if(body.revision!==record.revision||!canClose(record))fail('This case changed or has a recovery operation in progress. Refresh before closing.',409);
      const note=String(body.note||'').trim();if(note.length<10||note.length>2000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(note))fail('Enter a closure note (10–2,000 characters).');
      const at=new Date(now()).toISOString(),event={employeeId:profile?.id||user.uid,actorUid:user.uid,name:profile?.name||user.email,position:'System Admin',action:'close',note,at};
      record.status='completed';record.closure={at,note,actorUid:user.uid};record.revision++;record.updatedAt=at;record.approvals.push(event);record.history.push({...event,label:'Case closed · handled separately'});put(record);
      queue(record,'closed','closed-'+record.revision);
      return view(record,user,profile);
    }),
    autoApprove: db.transaction((id, rebuild) => {
      const record=get(id);if(record.status!=='pending'||record.automation?.status!=='checking'||rebuild.automatic!==true)fail('The recovery request changed.',409);
      const at=new Date(now()).toISOString();record.status='approved';record.rebuild=rebuild;record.identityVerification='system-verified';record.automation={status:'verified',at};record.revision++;record.updatedAt=at;
      const approval={employeeId:'system:account-recovery',name:'System',position:'Automated verification',action:'approve',note:'Email, station, account and EID matched the original account creation record. Name checked as auxiliary information only. Unverified, unused login confirmed.',at};
      record.approvals.push(approval);record.history.push({...approval,label:'Details verified automatically · account recreation authorized'});put(record);return record;
    }),
    create: db.transaction(body => {
      const id = String(body.requestId || '');
      if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id)) fail('Reload this page and try again.');
      const fields = {};
      for (const [key, target, label, min, max] of [['email','email','Email',3,254],['fullName','name','Full name',2,120],['station','station','Station',2,80],['account','account','Account',1,100],['eid','eid','EID',1,40],['reason','reason','Reason',10,3000]]) {
        const value = key==='reason'&&['lost-passkey','passkey-rebuild'].includes(body.issue)?(body.issue==='passkey-rebuild'?'Passkey reset did not resolve my login problem. Please review and recreate my login account.':'Lost passkey. Please verify my registered details and reset my passkeys.'):typeof body[key] === 'string' ? body[key].trim() : '';
        if (value.length < min || value.length > max || (key === 'reason' ? /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/ : /[\x00-\x1f\x7f]/).test(value)) fail(`${label} must contain ${min}–${max} characters.`);
        fields[target] = value;
      }
      fields.email = normal(fields.email); fields.station = fields.station.toUpperCase(); fields.account = fields.account.toUpperCase();
      if (!validEmail(fields.email)) fail('Enter a valid contact email address.');
      if (!Object.hasOwn(issues, body.issue)) fail('Select a login issue.');
      fields.issue = issues[body.issue]; fields.issueKey = body.issue;
      fields.registeredEmail = body.issue === 'email-access' ? normal(body.registeredEmail) : '';
      if (fields.registeredEmail && !validEmail(fields.registeredEmail)) fail('Enter a valid registered email address, or leave it blank if unknown.');
      const prior = db.prepare('SELECT data FROM account_recovery_requests WHERE id=?').get(id);
      if (prior) { const record = JSON.parse(prior.data); if (JSON.stringify(record.fields) !== JSON.stringify(fields)) fail('This request has changed. Reload before submitting a new request.', 409); return record; }
      if (all().filter(record => record.fields.email === fields.email && Date.parse(record.submittedAt) > now() - 3600000).length >= 3) fail('You have already requested assistance. Please check your email or try again in one hour.', 429);
      const at = new Date(now()).toISOString();
      const record = { id, reference: 'AR-' + id.slice(0,8).toUpperCase(), title: 'Account Recovery Request', revision: 1, status: 'pending', fields,
        employee: { id: 'external:' + id, name: fields.name, code: fields.eid, station: fields.station, account: fields.account, position: 'Employee' },
        stages: ['System Admin'], step: 0, submittedAt: at, updatedAt: at, approvals: [], history: [{ action: 'submit', label: 'Submitted · identity verification required', at }], identityVerification: 'required' };
      put(record); queue(record, 'submitted'); return record;
    }),
    list(user, profile) { checkAdmin(user); return { canManageRequests: true, employee: profile || {id:user.uid,position:'System Admin'}, requests: all().sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).map(record=>view(record,user,profile)) }; },
    read(user, id, profile) { checkAdmin(user); return view(get(id), user, profile); },
    decide: db.transaction((user, id, body, profile, emailChange, rebuild) => {
      checkAdmin(user); const record = get(id);
      if (body.revision !== record.revision || record.status !== 'pending') fail('Request changed. Refresh before reviewing.', 409);
      if (!['approve','reject'].includes(body.action)) fail('Choose approve or reject.');
      if(body.action==='reject'&&(record.rebuild?.oldDeleted||record.rebuild?.deletionStartedAt))fail('The login recreation has started. Resolve the operation before closing this request.',409);
      if(body.action==='reject')delete record.rebuild;
      const note = String(body.note || '').trim();
      if (note.length < 10 || note.length > 2000 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(note)) fail('Enter a response or resolution note (10–2,000 characters).');
      if (body.action === 'approve') {
        if(record.fields.issueKey==='lost-passkey')fail('Use the employee security settings to verify identity and reset passkeys for a manual case. Automatic resets require registered email confirmation.');
        const method = String(body.identityNote || '').trim();
        if (body.identityVerified !== true || method.length < 10 || method.length > 500 || /[\x00-\x1f\x7f]/.test(method)) fail('Independently verify the employee identity and record the method or reference.');
        record.identityVerification = 'verified'; record.identityNote = method;
        if (record.fields.issueKey === 'email-access') {
          if (!emailChange) fail('Select the employee and new email address before approving.');
          if (all().some(other=>other.id!==id&&other.emailChange?.state==='awaiting-verification'&&(other.emailChange.uid===emailChange.uid||other.emailChange.newEmail===emailChange.newEmail))) fail('This employee or new email already has a pending verification request.',409);
          record.emailChange = emailChange;
        }
        if (['verification-expired','passkey-rebuild'].includes(record.fields.issueKey)) {
          if (!rebuild || body.recreateConfirmed !== true) fail('Confirm deletion and recreation of the selected unverified login account.');
          if (all().some(other=>other.id!==id&&other.rebuild?.employeeId===rebuild.employeeId&&other.status==='approved')) fail('This employee already has a recovery operation in progress.',409);
          record.rebuild=rebuild;
        }
      }
      const at = new Date(now()).toISOString();
      record.status = body.action === 'approve' ? 'approved' : 'rejected'; record.revision++; record.updatedAt = at;
      const event = { employeeId: profile?.id || user.uid, actorUid:user.uid, name: profile?.name || user.email, position:'System Admin', action:body.action, note, at };
      record.approvals.push(event); record.history.push({...event,label:body.action==='approve'?'Identity verified & approved':'Rejected'});
      put(record); if(!record.rebuild)queue(record, record.emailChange ? 'verification' : 'decision');
      return view(record,user,profile);
    })
  };
}

export function registerRecoveryPublic(app, { store, rateLimit, origin, flush }) {
  app.post('/login-support-api/request', rateLimit({windowMs:15*60000,limit:20,standardHeaders:true,legacyHeaders:false,message:{error:'Too many requests. Please wait 15 minutes before trying again.'}}), async (req,res) => {
    res.set('Cache-Control','no-store');
    if (req.get('Origin') !== origin || req.get('Sec-Fetch-Site') === 'cross-site') return res.status(403).json({error:'Please submit this form from HAS-Station.'});
    if (!req.is('application/json')) return res.status(415).json({error:'Please use the account recovery form.'});
    try { const record = store.create(req.body || {}); void flush().catch(()=>{}); res.json({sent:true,saved:true,reference:record.reference}); }
    catch(error) { res.status(error.status || 500).json({error:error.status?error.message:'Unable to save your request. Please try again.'}); }
  });
}

export function registerRecoveryReview(app, { store, authenticate, profiles, employees, firebase, passkeys, readToken, flush }) {
  const profile = user => profiles.linked(user);
  const handler = fn => async (req,res) => { res.set('Cache-Control','private, no-store'); try { const user=req.loginUser||await authenticate(req); store.checkAdmin(user); res.json(await fn(req,user)); } catch(error) { res.status(error.status||503).json({error:error.status?error.message:'Account recovery is temporarily unavailable. Please retry.',code:error.code}); } };
  const targets = () => (employees.getAll?.() || employees.get()).employees.filter(row=>!row.mergedInto&&!row.accountDisabled&&!row.accountStatusPending&&!require('../migration-runtime/has/server/employees').ADMIN_EMAILS.has(normal(row.loginId)));
  app.get('/account-recovery-api',handler((req,user)=>store.list(user,profile(user))));
  app.get('/account-recovery-api/:id',handler((req,user)=>store.read(user,req.params.id,profile(user))));
  app.get('/account-recovery-api/:id/targets',handler((req,user)=>{store.read(user,req.params.id,profile(user));return {employees:targets().map(row=>({id:row.id,name:row.name,eid:row.code,station:row.station,account:row.account,email:row.loginId}))};}));
  app.post('/account-recovery-api/:id/close',handler((req,user)=>{passkeys.recentPasskey(user,readToken(req));const result=store.close(user,req.params.id,req.body||{},profile(user));void flush().catch(()=>{});return result;}));
  app.post('/account-recovery-api/:id/reopen',handler((req,user)=>{passkeys.recentPasskey(user,readToken(req));return store.reopen(user,req.params.id,req.body||{},profile(user));}));
  app.post('/account-recovery-api/:id/decision',handler(async(req,user)=>{
    passkeys.recentPasskey(user,readToken(req));
    const body=req.body||{},record=store.read(user,req.params.id,profile(user));let emailChange,rebuild;
    if(body.revision!==record.revision||record.status!=='pending')fail('Request changed. Refresh before reviewing.',409);
    if(body.action==='approve'&&record.fields.issueKey==='email-access'){
      const row=targets().find(row=>row.id===body.employeeId);if(!row)fail('Select an active employee account.');
      const newEmail=normal(body.newEmail);if(!validEmail(newEmail)||newEmail===normal(row.loginId))fail('Enter a valid new login email address.');
      if(require('../migration-runtime/has/server/employees').ADMIN_EMAILS.has(newEmail)||targets().some(other=>other.id!==row.id&&[other.loginId,other.username,other.email].some(value=>normal(value)===newEmail)))fail('This email is reserved or already in use.',409);
      let remote;const links=employees.db.prepare('SELECT uid,employee_id FROM employee_accounts').all();const linked=links.filter(link=>(employees.resolveId?.(link.employee_id)||link.employee_id)===row.id);
      if(linked.length!==1)fail('Resolve the employee login account link before changing the email.',409);
      remote=await firebase.getUser(linked[0].uid);
      if(remote.uid===user.uid||remote.disabled||normal(remote.email)!==normal(row.loginId)||!remote.providerData?.some(provider=>provider.providerId==='password')||require('../migration-runtime/has/server/employees').ADMIN_EMAILS.has(normal(remote.email)))fail('This login cannot be changed through account recovery.',409);
      try{const duplicate=await firebase.getUserByEmail(newEmail);if(duplicate.uid!==remote.uid)fail('This email is already used by another login.',409);}catch(error){if(error.code!=='auth/user-not-found')throw error;}
      if(!targets().some(current=>current.id===row.id&&normal(current.loginId)===normal(remote.email)))fail('Employee account changed. Refresh before reviewing.',409);
      emailChange={employeeId:row.id,uid:remote.uid,oldEmail:normal(remote.email),newEmail,state:'awaiting-verification',actor:user.email};
    }
    if(body.action==='approve'&&['verification-expired','passkey-rebuild'].includes(record.fields.issueKey)){
      const allowUsed=record.fields.issueKey==='passkey-rebuild';
      const row=targets().find(row=>row.id===body.employeeId);if(!row)fail('Select the employee whose login account needs to be recreated.');
      if(body.recreateConfirmed!==true)fail('Confirm deletion and recreation of this login account.');
      const links=employees.db.prepare('SELECT uid,employee_id FROM employee_accounts').all(),linked=links.filter(link=>(employees.resolveId?.(link.employee_id)||link.employee_id)===row.id);
      if(linked.length!==1||links.some(link=>link.uid===linked[0]?.uid&&(employees.resolveId?.(link.employee_id)||link.employee_id)!==row.id))fail('Resolve the employee login account link before recreating it.',409);
      const remote=await firebase.getUser(linked[0].uid);
      if(remote.uid===user.uid||remote.disabled||(!allowUsed&&remote.emailVerified)||normal(remote.email)!==normal(row.loginId)||!remote.providerData?.length||!remote.providerData.every(provider=>provider.providerId==='password')||require('../migration-runtime/has/server/employees').ADMIN_EMAILS.has(normal(remote.email)))fail('Only an unverified, unused employee password account can be recreated.',409);
      if(!allowUsed&&(passkeys.db.prepare('SELECT 1 FROM passkey_credentials WHERE uid=?').get(remote.uid)||passkeys.db.prepare("SELECT 1 FROM passkey_audit WHERE uid=? AND action IN ('passkey_registered','passkey_login','passkey_verified','totp_verified','recovery_code_used','recovery_completed') LIMIT 1").get(remote.uid)))fail('This account has already been used. Use the existing account support tools instead of deleting it.',409);
      rebuild={employeeId:row.id,oldUid:remote.uid,email:normal(remote.email),operationId:crypto.randomUUID(),actor:{uid:user.uid,email:user.email},state:'queued',oldDeleted:false,allowUsed};
    }
    const result=store.decide(user,record.id,body,profile(user),emailChange,rebuild);void flush().catch(()=>{});return result;
  }));
  app.post('/account-recovery-api/:id/resend-verification',handler((req,user)=>{
    passkeys.recentPasskey(user,readToken(req));const record=store.read(user,req.params.id,profile(user));
    if(record.emailChange?.state!=='awaiting-verification'||record.emailChange.verificationConfirmedAt||req.body?.revision!==record.revision)fail('Refresh this request before resending.',409);
    if(record.lastVerificationResend&&Date.now()-Date.parse(record.lastVerificationResend)<60000)fail('Wait a minute before resending.',429);
    record.revision++;record.lastVerificationResend=new Date().toISOString();store.put(record);store.queue(record,'verification','verification-'+record.revision);void flush().catch(()=>{});return store.read(user,record.id,profile(user));
  }));
  app.post('/account-recovery-api/:id/retry-email-sync',handler((req,user)=>{
    passkeys.recentPasskey(user,readToken(req));const record=store.read(user,req.params.id,profile(user));
    if(record.emailChange?.state!=='awaiting-verification'||record.emailChange.sync?.status!=='failed'||req.body?.revision!==record.revision)fail('Refresh this request before retrying.',409);
    record.emailChange.sync.nextAttempt=0;record.revision++;store.put(record);void flush().catch(()=>{});return store.read(user,record.id,profile(user));
  }));
  app.post('/account-recovery-api/:id/retry-rebuild',handler((req,user)=>{
    passkeys.recentPasskey(user,readToken(req));const record=store.read(user,req.params.id,profile(user));
    if(record.rebuild?.state!=='failed'||req.body?.revision!==record.revision)fail('Refresh this request before retrying.',409);
    if(record.rebuild.automatic&&!(record.rebuild.oldDeleted||record.rebuild.deletionStartedAt))fail('Automatic verification did not complete. Verify the employee identity and submit a manual approval.',409);
    const operation=employees.db.prepare('SELECT status FROM employee_account_creation WHERE operation_id=?').get(record.rebuild.operationId);
    if(['welcome_failed','rollback_pending'].includes(operation?.status)){
      if(operation.status==='rollback_pending')fail('Account cleanup is still in progress. Retry after cleanup completes.',409);
      record.rebuild.operationId=crypto.randomUUID();
    }
    record.rebuild.state='queued';delete record.rebuild.error;record.revision++;store.put(record);void flush().catch(()=>{});return store.read(user,record.id,profile(user));
  }));
}

export function createRecoveryWorker({ store, send, firebase, employees, passkeys, recreate, automaticCheck, lostPasskeys, now=Date.now, intervalMs=30000 }) {
  let running=false,closed=false;
  async function flush(){
    if(running||closed)return;running=true;
    try{
      if(lostPasskeys){
        lostPasskeys.expire();
        for(const record of store.all().filter(record=>record.status==='pending'&&record.fields.issueKey==='lost-passkey'&&!record.automation&&!record.passkeyReset)){
          try{await lostPasskeys.prepare(record);}
          catch(error){
            const latest=store.get(record.id);latest.automation={status:'manual',reason:error.status?error.message:'Automatic verification is temporarily unavailable. Administrator assistance is required.'};
            latest.revision++;latest.updatedAt=new Date(now()).toISOString();latest.history.push({action:'manual-review',label:'Passkey recovery needs administrator assistance',note:latest.automation.reason,at:latest.updatedAt});
            store.put(latest);store.queue(latest,'attention');
          }
        }
      }
      if(automaticCheck)for(const record of store.all().filter(record=>record.status==='pending'&&record.fields.issueKey==='verification-expired'&&!record.automation)){
        const at=new Date(now()).toISOString();record.automation={status:'checking',at};record.revision++;store.put(record);
        try{const plan=await automaticCheck(record);store.autoApprove(record.id,plan);}
        catch(error){const latest=store.get(record.id);latest.automation={status:'manual',at,reason:error.status?error.message:'Automatic verification could not be completed. Administrator review is required.'};latest.history.push({action:'manual-review',label:'Automatic verification incomplete · referred to administrator',note:latest.automation.reason,at});latest.revision++;store.put(latest);}
      }
      for(const record of store.all().filter(record=>record.status==='pending'&&record.automation?.status==='checking'&&now()-Date.parse(record.automation.at)>120000)){
        record.automation={status:'manual',reason:'Automatic verification was interrupted. Review this request manually.',at:new Date(now()).toISOString()};record.revision++;store.put(record);
      }
      for(const record of store.all().filter(record=>record.rebuild?.state==='queued')){
        try{if(!recreate)continue;await recreate(record);}
        catch(error){const latest=store.get(record.id);latest.rebuild.state='failed';latest.rebuild.error=error.status?error.message:'Account recreation did not finish. Retry to resume the same operation.';if(!latest.rebuild.oldDeleted&&!latest.rebuild.deletionStartedAt){latest.status='pending';latest.automation={status:'manual',reason:latest.rebuild.error};}latest.revision++;latest.updatedAt=new Date(now()).toISOString();store.put(latest);store.queue(latest,'attention','attention-'+latest.revision);}
      }
      for(const record of store.all().filter(record=>record.emailChange?.state==='awaiting-verification')){
        if(record.emailChange.sync?.nextAttempt>now())continue;
        try{
          const change=record.emailChange,remote=await firebase.getUser(change.uid);
          if(remote.disabled)fail('The login is disabled. Review the account before retrying synchronization.',409);
          if(normal(remote.email)===change.oldEmail&&!change.verificationConfirmedAt)continue;
          if(normal(remote.email)===change.newEmail&&!remote.emailVerified&&!change.verificationConfirmedAt)continue;
          if(normal(remote.email)!==change.newEmail||remote.emailVerified!==true)fail('The login email no longer matches the approved verified address. Review the Firebase account before retrying.',409);
          const latest=store.get(record.id);if(latest.emailChange?.state!=='awaiting-verification')continue;
          latest.emailChange.verificationConfirmedAt ||= new Date(now()).toISOString();
          latest.emailChange.sync={...latest.emailChange.sync,status:'syncing'};store.put(latest);
          const data=employees.getAll?.()||employees.get(),row=data.employees.find(row=>row.id===change.employeeId&&!row.mergedInto);
          if(!row||![change.oldEmail,change.newEmail].includes(normal(row.loginId))||row.accountDisabled||row.accountStatusPending)fail('The employee profile changed or is inactive. Review the employee account before retrying synchronization.',409);
          const links=employees.db.prepare('SELECT uid,employee_id FROM employee_accounts').all();
          if(!links.some(link=>link.uid===change.uid&&(employees.resolveId?.(link.employee_id)||link.employee_id)===row.id)||links.some(link=>link.uid===change.uid&&(employees.resolveId?.(link.employee_id)||link.employee_id)!==row.id)||links.some(link=>link.uid!==change.uid&&(employees.resolveId?.(link.employee_id)||link.employee_id)===row.id))fail('The employee login link changed. Resolve the account link before retrying synchronization.',409);
          if(normal(row.loginId)!==change.newEmail){
            const updated={...row,loginId:change.newEmail,username:normal(row.username)===change.oldEmail?change.newEmail:row.username,email:normal(row.email)===change.oldEmail?change.newEmail:row.email};
            employees.save({revision:data.revision,employees:data.employees.map(person=>person.id===row.id?updated:person)},{email:change.actor});
          }
          await firebase.revokeRefreshTokens(change.uid);passkeys.revokeSessions(change.uid,change.actor);
          const current=store.get(record.id);current.status='completed';current.emailChange.state='verified';current.emailChange.verifiedAt=new Date(now()).toISOString();current.updatedAt=current.emailChange.verifiedAt;current.revision++;
          current.emailChange.sync={status:'completed',attempts:current.emailChange.sync?.attempts||0};
          current.history.push({action:'complete',label:'New email verified · previous login email replaced',at:current.updatedAt});store.put(current);store.queue(current,'completed');
        }catch(error){
          const current=store.get(record.id),previous=current.emailChange.sync,attempts=(previous?.attempts||0)+1;
          const message=error.status?error.message:'Email status check or synchronization failed. The system will retry automatically; an administrator can retry now.';
          current.emailChange.sync={status:'failed',attempts,error:message,errorCode:error.code||null,lastAttempt:new Date(now()).toISOString(),nextAttempt:now()+Math.min(3600000,30000*2**Math.min(attempts-1,7))};
          current.revision++;current.updatedAt=new Date(now()).toISOString();
          if(!previous?.error||previous.error!==message){current.history.push({action:'email-sync-failed',label:'Email recovery needs attention',note:message,at:current.updatedAt});store.queue(current,'attention','email-sync-'+current.revision);}
          store.put(current);
        }
      }
      store.db.prepare("UPDATE account_recovery_mail SET status='pending' WHERE status='sending' AND next_attempt<=?").run(now());
      for(const job of store.db.prepare("SELECT * FROM account_recovery_mail WHERE status='pending' AND next_attempt<=? ORDER BY rowid LIMIT 10").all(now())){
        const record=job.kind==='closed'&&job.payload?JSON.parse(job.payload):store.get(job.request_id);
        if(job.kind==='verification'&&(record.emailChange?.state!=='awaiting-verification'||record.emailChange.verificationConfirmedAt)){store.db.prepare("UPDATE account_recovery_mail SET status='obsolete' WHERE id=?").run(job.id);continue;}
        store.db.prepare("UPDATE account_recovery_mail SET status='sending',attempts=attempts+1,next_attempt=? WHERE id=?").run(now()+120000,job.id);
        try{const id=await send({...job,attempts:job.attempts+1},record);if(!id)throw Error('No delivery acknowledgment');store.db.prepare("UPDATE account_recovery_mail SET status='sent',message_id=? WHERE id=?").run(id,job.id);}
        catch{store.db.prepare("UPDATE account_recovery_mail SET status='pending',next_attempt=? WHERE id=?").run(now()+Math.min(3600000,30000*2**Math.min(job.attempts,7)),job.id);}
      }
    }finally{running=false;}
  }
  const timer=intervalMs>0?setInterval(()=>void flush().catch(()=>{}),intervalMs):null;timer?.unref();
  return {flush,close(){closed=true;if(timer)clearInterval(timer);}};
}

export function createExpiredAccountRebuilder({store,employees,passkeys,firebase,directory,welcome,processor,verifyAutomatic}){
  return async record=>{
    const plan=record.rebuild;
    const allowUsed=plan.allowUsed===true;
    if(allowUsed&&(plan.automatic||record.fields.issueKey!=='passkey-rebuild'||record.identityVerification!=='verified'||!record.approvals.some(event=>event.action==='approve'&&event.actorUid===plan.actor.uid)))fail('Manual identity verification and administrator approval are required for this fallback.',403);
    if(plan.automatic){
      if(record.automation?.status!=='verified')fail('Automatic verification evidence is missing.',409);
      if(!plan.oldDeleted){
        let missing=false;
        if(plan.deletionStartedAt)try{await firebase.getUser(plan.oldUid);}catch(error){if(error.code!=='auth/user-not-found')throw error;missing=true;}
        if(!missing){if(!verifyAutomatic)fail('Automatic verification is unavailable.',503);const checked=await verifyAutomatic(record);if(checked.oldUid!==plan.oldUid||checked.employeeId!==plan.employeeId)fail('The account changed after verification.',409);}
      }
    }else store.checkAdmin(plan.actor);
    let row=(employees.getAll?.()||employees.get()).employees.find(row=>row.id===plan.employeeId&&!row.mergedInto);
    if(!row||row.accountDisabled||row.accountStatusPending||require('../migration-runtime/has/server/employees').ADMIN_EMAILS.has(normal(row.loginId))||normal(row.loginId)!==plan.email)fail('The employee profile changed. Review it before retrying.',409);
    if(!plan.oldDeleted){
      let remote;try{remote=await firebase.getUser(plan.oldUid);}catch(error){if(error.code!=='auth/user-not-found')throw error;}
      if(remote&&(remote.disabled||(!allowUsed&&remote.emailVerified)||normal(remote.email)!==plan.email||!remote.providerData?.length||!remote.providerData.every(provider=>provider.providerId==='password')))fail('This account is no longer eligible for recreation.',409);
      if(!allowUsed&&(passkeys.db.prepare('SELECT 1 FROM passkey_credentials WHERE uid=?').get(plan.oldUid)||passkeys.db.prepare("SELECT 1 FROM passkey_audit WHERE uid=? AND action IN ('passkey_registered','passkey_login','passkey_verified','totp_verified','recovery_code_used','recovery_completed') LIMIT 1").get(plan.oldUid)))fail('This account has already been used and cannot be deleted here.',409);
      const links=employees.db.prepare('SELECT uid,employee_id FROM employee_accounts WHERE employee_id=? OR uid=?').all(row.id,plan.oldUid);
      if(links.some(link=>link.uid!==plan.oldUid||link.employee_id!==row.id))fail('The account link changed. Review it before retrying.',409);
      if(!remote&&!plan.deletionStartedAt)fail('The original login is missing without a recorded deletion. Administrator review is required.',409);
      if(!plan.deletionStartedAt){const latest=store.get(record.id);latest.rebuild.deletionStartedAt=new Date().toISOString();latest.revision++;store.put(latest);}
      if(remote)await directory.remove(plan.oldUid);
      passkeys.deleteAccount(plan.oldUid,plan.actor.email);
      employees.db.prepare('DELETE FROM employee_accounts WHERE uid=? AND employee_id=?').run(plan.oldUid,row.id);
      const latest=store.get(record.id);latest.rebuild.oldDeleted=true;latest.history.push({action:'remove-login',label:allowUsed?'Login removed after failed passkey recovery · employee profile retained':'Unverified login removed · employee profile retained',at:new Date().toISOString()});store.put(latest);
    }
    row=(employees.getAll?.()||employees.get()).employees.find(person=>person.id===plan.employeeId&&!person.mergedInto);
    const result=await processor.createAccount({employeeAdmin:plan.actor,employeeAccess:{mode:'admin',canManagePending:true},body:{operationId:plan.operationId,revision:employees.get().revision,employeeId:row.id,email:plan.email,name:row.name,station:row.station,account:row.account,position:row.position,password:crypto.randomBytes(18).toString('base64url')+'aA1!'}});
    if(result.welcomeEmail?.status!=='sent')fail('Welcome email has not been acknowledged. Retry to resume this operation.',503);
    const latest=store.get(record.id);latest.rebuild.state='completed';latest.status='completed';latest.revision++;latest.updatedAt=new Date().toISOString();latest.history.push({action:'complete',label:'Login account recreated · Welcome Email sent',at:latest.updatedAt});store.put(latest);
  };
}

export function createAutomaticRecoveryCheck({store,employees,passkeys,firebase,now=Date.now}){
  const sameName=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  return async record=>{
    const fields=record.fields,db=employees.db;
    const exists=table=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
    if(!['new_access_requests','employee_account_creation','account_welcome_mail','employee_accounts'].every(exists))fail('Original account creation records are unavailable. Manual review is required.',409);
    const rows=(employees.getAll?.()||employees.get()).employees.filter(row=>!row.mergedInto&&normal(row.loginId)===fields.email);
    if(rows.length!==1)fail('The submitted email does not identify one employee account. Manual review is required.',409);
    const row=rows[0];
    if(row.accountDisabled||row.accountStatusPending||require('../migration-runtime/has/server/employees').ADMIN_EMAILS.has(normal(row.loginId))||String(row.station).toUpperCase()!==fields.station||String(row.account).toUpperCase()!==fields.account||normal(row.username)!==fields.email||(fields.registeredEmail&&fields.registeredEmail!==fields.email))fail('Submitted details do not match the employee account. Manual review is required.',409);
    const allLinks=db.prepare('SELECT uid,employee_id FROM employee_accounts').all(),links=allLinks.filter(link=>(employees.resolveId?.(link.employee_id)||link.employee_id)===row.id);
    if(links.length!==1||allLinks.some(link=>link.uid===links[0]?.uid&&(employees.resolveId?.(link.employee_id)||link.employee_id)!==row.id))fail('The employee login link is ambiguous. Manual review is required.',409);
    const uid=links[0].uid,operation=db.prepare("SELECT * FROM employee_account_creation WHERE uid=? AND status='complete'").get(uid);
    const intent=operation&&JSON.parse(operation.intent),original=intent?.requestId&&db.prepare('SELECT data FROM new_access_requests WHERE id=?').get(intent.requestId),request=original&&JSON.parse(original.data);
    if(!request||!['approved','completed'].includes(request.status)||normal(request.fields.email)!==fields.email||String(request.fields.eid||'').trim()!==fields.eid||String(request.fields.station).toUpperCase()!==fields.station||String(request.fields.account).toUpperCase()!==fields.account||operation.employee_id!==row.id||!db.prepare("SELECT 1 FROM account_welcome_mail WHERE operation_id=? AND uid=? AND email=? AND status='sent'").get(operation.operation_id,uid,fields.email))fail('Email, station, account and EID could not all be verified against the original approved request. Manual review is required.',409);
    if(store.all().some(other=>other.id!==record.id&&other.fields.email===fields.email&&other.rebuild?.automatic&&Date.parse(other.submittedAt)>now()-86400000))fail('An automatic recovery was already requested for this account. Manual review is required.',429);
    const remote=await firebase.getUser(uid);
    if(remote.emailVerified||remote.disabled||normal(remote.email)!==fields.email||!remote.providerData?.length||!remote.providerData.every(provider=>provider.providerId==='password'))fail('This login is verified, disabled or uses another sign-in method. Manual review is required.',409);
    if(passkeys.db.prepare('SELECT 1 FROM passkey_credentials WHERE uid=?').get(uid)||passkeys.db.prepare("SELECT 1 FROM passkey_audit WHERE uid=? AND action IN ('passkey_registered','passkey_login','passkey_verified','totp_verified','recovery_code_used','recovery_completed') LIMIT 1").get(uid))fail('This account has already been used. Manual review is required.',409);
    return {employeeId:row.id,oldUid:uid,email:fields.email,operationId:crypto.randomUUID(),actor:{uid:'system:account-recovery',email:'account-recovery@has-station.com'},state:'queued',oldDeleted:false,automatic:true,originalRequestId:intent.requestId,nameMatches:sameName(row.name)===sameName(fields.name)};
  };
}
