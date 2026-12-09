const crypto=require('node:crypto');
const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions');
const valid=v=>typeof v==='string'&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v)&&v.length<=254;
function report(message){
 const headers=message.payload?.headers||[],from=headers.find(h=>h.name.toLowerCase()==='from')?.value||'';
 if(!/\b(?:mailer-daemon|postmaster)@/i.test(from))return null;
 const chunks=[];
 function walk(p){for(const h of p.headers||[])if(/^(message-id|original-message-id|references|in-reply-to)$/i.test(h.name))chunks.push(h.value);if(p.body?.data)chunks.push(Buffer.from(p.body.data,'base64url').toString('utf8'));for(const c of p.parts||[])walk(c);}
 walk(message.payload||{});const text=chunks.join('\n');
 const operation=text.match(/<has-welcome-([^<>\s]+)@has-station\.com>/i)?.[1];
 const originalIds=[...text.matchAll(/<(?:[^<>\s]+)@(?:[^<>\s]+)>/g)].map(m=>m[0]);
 if(!operation&&!originalIds.length)return null;
 const status=text.match(/^Status:\s*([45]\.\d+\.\d+)/im)?.[1]||text.match(/\b([45]\.\d+\.\d+)\b/)?.[1];
 if(!status)return null;
 const diagnostic=text.match(/^Diagnostic-Code:\s*([^\r\n]+(?:\r?\n[ \t]+[^\r\n]+)*)/im)?.[1];
 return {operation,originalIds,kind:status.startsWith('4')?'delayed':'failed',reason:(diagnostic||status).replace(/\s+/g,' ').slice(0,600)};
}
function createWelcomeFailure({db,open,rollback=async()=>null,rollbackState=()=>null,now=Date.now,getClient=()=>require('./hasPbbGmail').getClient()}){
 db.exec(`CREATE TABLE IF NOT EXISTS account_welcome_failure(operation_id TEXT,kind TEXT,reason TEXT,PRIMARY KEY(operation_id,kind));
 CREATE TABLE IF NOT EXISTS account_welcome_message_reference(message_id TEXT PRIMARY KEY,rfc_id TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS account_welcome_failure_notice(operation_id TEXT,kind TEXT,recipient TEXT,sent_at TEXT,message_id TEXT,PRIMARY KEY(operation_id,kind,recipient));
 CREATE TABLE IF NOT EXISTS account_welcome_bounce_seen(message_id TEXT PRIMARY KEY,at INTEGER NOT NULL);`);
 let nextScan=0;
 const record=(operation,kind,reason)=>db.prepare('INSERT OR IGNORE INTO account_welcome_failure VALUES(?,?,?)').run(operation,kind,reason);
 async function tick(){
  for(const issue of db.prepare("SELECT operation_id FROM account_welcome_failure WHERE kind IN ('failed','send-error')").all())await rollback(issue.operation_id);
  const {gmail,userId,sender}=getClient();
  if(now()>=nextScan){
   const references=new Map();
   for(const row of db.prepare('SELECT operation_id,message_id FROM account_welcome_mail WHERE sent_at IS NOT NULL AND message_id IS NOT NULL').all()){
    let ref=db.prepare('SELECT rfc_id FROM account_welcome_message_reference WHERE message_id=?').get(row.message_id)?.rfc_id;
    if(!ref){
     try{const original=await gmail.users.messages.get({userId,id:row.message_id,format:'metadata',metadataHeaders:['Message-ID']},{timeout:30000});ref=original.data.payload?.headers?.find(h=>h.name.toLowerCase()==='message-id')?.value;}catch(e){if(e.code===404)continue;throw e;}
     if(ref)db.prepare('INSERT OR REPLACE INTO account_welcome_message_reference VALUES(?,?)').run(row.message_id,ref);
    }
    if(ref)references.set(ref,row.operation_id);
   }
   // A bounce already matched to a welcome operation (or not a welcome bounce at all) is not downloaded again.
   db.prepare('DELETE FROM account_welcome_bounce_seen WHERE at<?').run(now()-32*86400000);
   const seen=db.prepare('SELECT 1 FROM account_welcome_bounce_seen WHERE message_id=?'),markSeen=db.prepare('INSERT OR IGNORE INTO account_welcome_bounce_seen VALUES(?,?)');
   let pageToken;
   do{
    const page=await gmail.users.messages.list({userId,q:'in:anywhere newer_than:30d {from:mailer-daemon from:postmaster}',maxResults:100,...(pageToken?{pageToken}:{})},{timeout:30000});
    for(const m of page.data.messages||[]){
     if(seen.get(m.id))continue;
     const response=await gmail.users.messages.get({userId,id:m.id,format:'full'},{timeout:30000});const issue=report(response.data);
     if(issue&&!issue.operation)issue.operation=issue.originalIds.map(id=>references.get(id)).find(Boolean);
     if(issue&&issue.operation&&db.prepare('SELECT 1 FROM account_welcome_mail WHERE operation_id=? AND sent_at IS NOT NULL').get(issue.operation))record(issue.operation,issue.kind,issue.reason);
     // An unmatched welcome bounce is read again next scan, in case its welcome reference is learned later.
     if(!issue||issue.operation)markSeen.run(m.id,now());
    }
    pageToken=page.data.nextPageToken;
   }while(pageToken);
   nextScan=now()+300000;
  }
  const stored=db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get();
  const people=JSON.parse(stored?.data||'{"employees":[]}').employees;
  for(const issue of db.prepare('SELECT f.*,w.email,w.payload FROM account_welcome_failure f JOIN account_welcome_mail w USING(operation_id)').all()){
   if(issue.kind==='failed'||issue.kind==='send-error')await rollback(issue.operation_id);
   const accountState=rollbackState(issue.operation_id)?.status;
   const accountNote=accountState==='removed'?'The new HAS-Station login and Firebase account have been removed. Please confirm or correct the email address before creating the account again.':accountState==='pending'?'Account cleanup is pending and will be retried automatically.':accountState==='protected'?'The account has been retained for manual review because it has been used or its identity has changed.':'The account remains created while email delivery is pending.';
   const payload=open(issue.payload),scope={station:payload.station,account:payload.account};
   const managers=people.filter(p=>!p.accountDisabled&&!p.accountStatusPending&&!p.mergedInto&&!groups.isHeadquarter(p)&&positions.normalize(p.position)==='Business Manager'&&groups.belongs(p,scope));
   for(const to of new Set(managers.map(p=>[p.companyEmail,p.email,p.loginId].map(v=>String(v||'').trim().toLowerCase()).find(valid)).filter(valid))){
    if(db.prepare('SELECT 1 FROM account_welcome_failure_notice WHERE operation_id=? AND kind=? AND recipient=?').get(issue.operation_id,issue.kind,to))continue;
    const hash=crypto.createHash('sha256').update(JSON.stringify([issue.operation_id,issue.kind,to])).digest('hex');
    const messageId=`has-welcome-alert-${hash}@has-station.com`;
    const existing=await gmail.users.messages.list({userId,q:`in:sent to:${to} subject:WELCOME-ERR-${hash}`,maxResults:1},{timeout:30000});
    let id=existing.data.messages?.[0]?.id;
    if(!id){
     const candidates=await gmail.users.messages.list({userId,q:`in:sent to:${to} subject:"HAS-Station welcome email"`,maxResults:100},{timeout:30000});
     for(const candidate of candidates.data.messages||[]){
      const prior=await gmail.users.messages.get({userId,id:candidate.id,format:'metadata',metadataHeaders:['X-HAS-Notification-ID']},{timeout:30000});
      if(prior.data.payload?.headers?.some(h=>h.name.toLowerCase()==='x-has-notification-id'&&h.value===hash)){id=candidate.id;break;}
     }
    }
    if(!id){
     const subject=`HAS-Station welcome email ${issue.kind} - ${String(scope.station||'').replace(/[\r\n]/g,'')} / ${String(scope.account||'').replace(/[\r\n]/g,'')}`;
     const text=`The employee welcome email has a delivery problem.\n\nEmployee: ${payload.name}\nLogin email: ${issue.email}\nStation / Account: ${scope.station} / ${scope.account}\nDelivery status: ${issue.kind}\n\n${issue.kind==='delayed'?'This is a temporary delivery delay. The mail provider may continue retrying.':issue.kind==='send-error'?'The mail service did not acknowledge sending.':'The welcome email could not be delivered.'}\nPlease contact the employee, confirm the email address and ask them to resolve the mailbox issue.\n${accountNote} This notice contains no password or verification link.`;
     const template=require('./emailTemplate');
     const html=template.render({category:'HAS-STATION / WELCOME',title:issue.kind==='delayed'?'Welcome email delayed':'Welcome email failed',intro:'The employee welcome email has a delivery problem.',details:[['Employee',payload.name],['Login email',issue.email],['Station / Account',`${scope.station} / ${scope.account}`],['Delivery status',issue.kind==='send-error'?'Failed to send':issue.kind==='delayed'?'Delayed':'Failed']],text:accountNote+'\n\nPlease contact the employee and confirm the email address before creating or retrying the account.'});
     const raw=[`From: HAS-STATION <${sender}>`,`To: ${to}`,...require('./businessManagerMailCc').headers(require('./businessManagerMailCc').forAccount(people,scope,to),to),`Subject: ${subject}`,`Message-ID: <${messageId}>`,`X-HAS-Notification-ID: ${hash}`,'MIME-Version: 1.0',`Content-Type: multipart/alternative; boundary="has_notice_${hash}"`,'','--has_notice_'+hash,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(text).toString('base64'),'--has_notice_'+hash,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(html).toString('base64'),'--has_notice_'+hash+'--'].join('\r\n');
     id=(await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false})).data.id;
    }
    if(!id)throw Error('No BM notice acknowledgement');
    db.prepare('INSERT OR IGNORE INTO account_welcome_failure_notice VALUES(?,?,?,?,?)').run(issue.operation_id,issue.kind,to,new Date(now()).toISOString(),id);
   }
  }
 }
 return {tick,record};
}
module.exports={createWelcomeFailure,report};
