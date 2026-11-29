const crypto=require('node:crypto');
const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const emailOK=value=>typeof value==='string'&&value.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
const active=row=>!row.mergedInto&&!row.accountDisabled&&!row.accountStatusPending;
function dateInPacific(now){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
function addMonths(date,months){
 const [year,month,day]=date.split('-').map(Number),first=new Date(Date.UTC(year,month-1+months,1));
 const last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 first.setUTCDate(Math.min(day,last));return first.toISOString().slice(0,10);
}
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
function reminders(people,now){
 const today=dateInPacific(now),cutoff=addMonths(today,3),result=new Map();
 const managers=people.filter(row=>active(row)&&positions.normalize(row.position)==='Business Manager'&&!groups.isHeadquarter(row));
 for(const row of people.filter(active))for(const [kind,idKey,dateKey] of [['TBIT / other station','pbbId','pbbExpiry'],['MSC - LAX','pbbMscId','pbbMscExpiry']]){
  const expiry=row[dateKey],certificate=String(row[idKey]||'').trim();
  if(!certificate||!validDate(expiry)||expiry<today||expiry>=cutoff)continue;
  for(const scope of groups.memberships(row))for(const manager of managers.filter(manager=>groups.same(groups.scope(manager),scope))){
   const to=String(manager.companyEmail||'').trim().toLowerCase();if(!emailOK(to))continue;
   const id=hash(JSON.stringify([row.id,idKey,certificate,expiry,groups.key(scope),to]));
   result.set(id,{id,to,cc:require('./businessManagerMailCc').forAccount(people,scope,to),name:row.name,kind,certificate,expiry,...scope});
  }
 }
 return [...result.values()];
}
function message(item){
 return {to:item.to,cc:item.cc||[],subject:`PBB certificate expiry reminder - ${item.station}/${item.account}`,
  text:[`PBB qualification expires in less than 3 months.`,`Station / Account: ${item.station} / ${item.account}`,`Employee: ${item.name}`,`Certificate: ${item.kind}`,`PBB ID: ${item.certificate}`,`Valid through: ${item.expiry}`,'','Please arrange renewal and update the PBB ID and valid-through date in HAS-STATION.','PBB > Config > Employees','https://has-station.com/has-pbb.html','','This reminder is sent once per certificate and expiry date to the account Business Manager.'].join('\n')};
}
function createSender(getClient=()=>require('./hasPbbGmail').getClient()){
 return async(item,key)=>{
  if(!emailOK(item.to)||/[\r\n]/.test(item.subject))throw Error('Invalid expiry email.');
  const {gmail,userId}=await getClient(),sender=require('./hasPbbGmail').sender;
  const profile=await gmail.users.getProfile({userId},{timeout:30000});
  if(String(profile.data.emailAddress||'').toLowerCase()!==sender)throw Error('PBB Gmail sender mismatch.');
  const ref='PBB-EXP-'+key.slice(0,20);
  const sent=await gmail.users.messages.list({userId,q:'in:sent to:'+item.to+' {rfc822msgid:has-pbb-expiry-'+key+'@has-station.com subject:'+ref+' subject:"'+item.subject+'"}',maxResults:500},{timeout:30000});
  for(const candidate of sent.data.messages||[]){
   const found=await gmail.users.messages.get({userId,id:candidate.id,format:'metadata',metadataHeaders:['Subject','To','Message-ID','X-HAS-Notification-ID']},{timeout:30000});
   const headers=Object.fromEntries((found.data.payload?.headers||[]).map(header=>[header.name.toLowerCase(),header.value]));
   const recipients=String(headers.to||'').toLowerCase().split(',').map(value=>value.match(/<([^>]+)>/)?.[1]||value.trim());
   if(recipients.includes(item.to)&&(headers['x-has-notification-id']===key||headers['message-id']==='<has-pbb-expiry-'+key+'@has-station.com>'||headers.subject===item.subject+' - '+ref))return candidate.id;
  }
  const html=require('./emailTemplate').render({category:'HAS-STATION / PBB QUALIFICATION',title:'PBB certificate expiry reminder',text:item.text,url:'https://has-station.com/has-pbb.html',button:'Review PBB certificates'});
  const boundary='has_pbb_expiry_'+key,encoded=value=>Buffer.from(value).toString('base64').match(/.{1,76}/g).join('\r\n');
  const raw=['From: HAS-STATION <'+sender+'>','To: '+item.to,...require('./businessManagerMailCc').headers(item.cc,item.to),'Subject: '+item.subject,'Message-ID: <has-pbb-expiry-'+key+'@has-station.com>','X-HAS-Notification-ID: '+key,'MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',encoded(item.text),'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',encoded(html),'--'+boundary+'--'].join('\r\n');
  const response=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});
  if(!response.data.id)throw Error('No Gmail delivery acknowledgement.');return response.data.id;
 };
}
function createExpiryMailer({db,employees,now=()=>new Date(),sendEmail=createSender(),intervalMs=3600000,startDelayMs=15000}){
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_expiry_mail(id TEXT PRIMARY KEY,sent_at TEXT,message_id TEXT,next_attempt_at TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,error TEXT)');
 let busy=false,closed=false;
 async function tick(){
  if(busy||closed||process.env.HAS_PBB_EXPIRY_EMAIL==='disabled')return {sent:0};busy=true;
  let sent=0,failed=0;
  try{
   const instant=now().toISOString();
   // Rebuild from current records: renewed certificates, changed accounts and former managers cannot receive stale queued mail.
   const pending=reminders(employees.get().employees,now()).filter(item=>{const prior=db.prepare('SELECT * FROM has_pbb_expiry_mail WHERE id=?').get(item.id);return !prior?.sent_at&&(!prior||prior.next_attempt_at<=instant);}).slice(0,25);
   for(const item of pending){
    if(closed)break;
    db.prepare('INSERT OR IGNORE INTO has_pbb_expiry_mail(id,next_attempt_at) VALUES(?,?)').run(item.id,instant);
    try{
     const messageId=await sendEmail(message(item),item.id);if(!messageId)throw Error('No mail delivery acknowledgement.');
     db.prepare('UPDATE has_pbb_expiry_mail SET sent_at=?,message_id=?,attempts=attempts+1,error=NULL WHERE id=?').run(now().toISOString(),messageId,item.id);sent++;
    }catch(error){
     db.prepare('UPDATE has_pbb_expiry_mail SET attempts=attempts+1,error=?,next_attempt_at=? WHERE id=?').run(String(error.message||error).slice(0,1000),new Date(now().getTime()+3600000).toISOString(),item.id);failed++;
    }
   }
   return {sent,failed};
  }finally{busy=false;}
 }
 const run=()=>void tick().then(result=>{if(result.sent||result.failed)console.log('PBB expiry reminders:',JSON.stringify(result));}).catch(error=>console.error('PBB expiry reminders:',error.message));
 const timer=setInterval(run,intervalMs),startup=setTimeout(run,startDelayMs);timer.unref?.();startup.unref?.();
 return {tick,close(){closed=true;clearInterval(timer);clearTimeout(startup);}};
}
module.exports={createExpiryMailer,reminders,addMonths,createSender,message};
