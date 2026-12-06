// Login accounts that are never verified are removed after 14 days.
// Day 12: warning email with a fresh setup link. Day 14 (and at least 2 days after the warning):
// the Firebase login is deleted, the employee profile is kept, and the person plus the requester
// (or the administrator who created the account) are told. Accounts that have ever signed in,
// have a passkey, are disabled, use another provider, or belong to an administrator are never touched.
const DAY=86400000;
const normal=value=>String(value||'').trim().toLowerCase();

export function createUnverifiedCleanup({db,firebase,removeLogin,sendWarning,sendRemoved,isProtected=()=>false,hasPasskey=()=>false,now=Date.now,intervalMs=30*60000,batch=10,timeZone='America/Los_Angeles',hours=[9,17],warnAfter=12*DAY,removeAfter=14*DAY,noticeGap=2*DAY,log=console}){
 // An administrator can give an account more time: its 14 days then count from `start` instead of creation.
 db.exec('CREATE TABLE IF NOT EXISTS account_cleanup_extensions(uid TEXT PRIMARY KEY,email TEXT NOT NULL,start INTEGER NOT NULL,reason TEXT,created_at TEXT NOT NULL)');
 const extended=uid=>db.prepare('SELECT start FROM account_cleanup_extensions WHERE uid=?').get(uid)?.start||0;
 db.exec(`CREATE TABLE IF NOT EXISTS account_unverified_cleanup(uid TEXT PRIMARY KEY,email TEXT NOT NULL,warn_status TEXT,warn_attempts INTEGER NOT NULL DEFAULT 0,warned_at INTEGER,remove_status TEXT,remove_attempts INTEGER NOT NULL DEFAULT 0,removed_at INTEGER,error TEXT)`);
 const exists=table=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
 const workingHours=()=>{const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric',hourCycle:'h23'}).format(new Date(now())));return hour>=hours[0]&&hour<hours[1];};
 const state=uid=>db.prepare('SELECT * FROM account_unverified_cleanup WHERE uid=?').get(uid);
 const save=(uid,email,fields)=>{
  db.prepare('INSERT OR IGNORE INTO account_unverified_cleanup(uid,email) VALUES(?,?)').run(uid,email);
  const keys=Object.keys(fields);db.prepare('UPDATE account_unverified_cleanup SET '+keys.map(k=>k+'=?').join(',')+' WHERE uid=?').run(...keys.map(k=>fields[k]),uid);
 };
 // Only login accounts that this application created or linked to an employee profile.
 const managedUids=()=>{
  const ids=new Set();
  if(exists('employee_account_creation'))for(const row of db.prepare("SELECT uid FROM employee_account_creation WHERE status IN ('complete','linked')").all())ids.add(row.uid);
  if(exists('employee_accounts'))for(const row of db.prepare('SELECT uid FROM employee_accounts').all())ids.add(row.uid);
  return [...ids];
 };
 const eligible=user=>{
  if(!user||!user.email||user.emailVerified||user.disabled)return false;
  if(user.metadata?.lastSignInTime||user.metadata?.lastRefreshTime)return false;
  if((user.providerData||[]).some(p=>p.providerId!=='password'))return false;
  if(isProtected(normal(user.email))||hasPasskey(user.uid))return false;
  return Number.isFinite(Date.parse(user.metadata?.creationTime));
 };
 async function users(uids){
  const out=[];
  for(let i=0;i<uids.length;i+=100){const {users}=await firebase.getUsers(uids.slice(i,i+100).map(uid=>({uid})));out.push(...users);}
  return out;
 }
 // Who asked for the account: the access-request submitter, otherwise the administrator who created it.
 async function requester(uid,email){
  try{
   const op=exists('employee_account_creation')&&db.prepare('SELECT actor,intent FROM employee_account_creation WHERE uid=?').get(uid);
   const intent=op?JSON.parse(op.intent||'{}'):{};
   if(exists('new_access_requests')&&exists('pbb_employees')){
    const requests=db.prepare('SELECT data FROM new_access_requests').all().map(r=>JSON.parse(r.data));
    const request=requests.find(r=>intent.requestId&&r.id===intent.requestId)||requests.filter(r=>normal(r.fields?.email)===normal(email)).sort((a,b)=>String(b.submittedAt||'').localeCompare(String(a.submittedAt||'')))[0];
    const id=request?.employee?.id||request?.history?.find(e=>e.action==='submit')?.employeeId;
    if(id){const people=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data).employees;const person=people.find(p=>p.id===id);const to=normal(person?.loginId||person?.email||person?.companyEmail);if(to.includes('@'))return {email:to,name:person.name||''};}
   }
   if(op?.actor){const actor=await firebase.getUser(op.actor).catch(()=>null);if(actor?.email)return {email:normal(actor.email),name:actor.displayName||''};}
  }catch(error){log.error?.('Unverified cleanup requester lookup failed:',error.message);}
  return null;
 }
 const profileName=uid=>{
  try{const link=exists('employee_accounts')&&db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(uid);if(!link)return '';return JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data).employees.find(p=>p.id===link.employee_id)?.name||'';}catch{return '';}
 };
 const ready=(status,attempts,at)=>!status||status==='failed'&&attempts<3&&now()-(at||0)>=6*3600000;

 let running=false,closed=false;
 async function run(){
  if(running||closed||!workingHours())return {warned:0,removed:0};
  running=true;let warned=0,removed=0,work=0;
  try{
   const t=now();
   for(const user of await users(managedUids())){
    if(work>=batch)break;
    if(!eligible(user))continue;
    const created=Math.max(Date.parse(user.metadata.creationTime),extended(user.uid)),age=t-created,row=state(user.uid);
    if(age<warnAfter)continue;
    if(row?.warn_status!=='sent'){
     if(!ready(row?.warn_status,row?.warn_attempts,row?.warned_at))continue;
     work++;const removeOn=Math.max(created+removeAfter,t+noticeGap);
     try{await sendWarning(user.email,{name:user.displayName||profileName(user.uid),removeOn:new Date(removeOn)});save(user.uid,user.email,{warn_status:'sent',warn_attempts:(row?.warn_attempts||0)+1,warned_at:t,error:null});warned++;}
     catch(error){save(user.uid,user.email,{warn_status:'failed',warn_attempts:(row?.warn_attempts||0)+1,warned_at:t,error:String(error.message).slice(0,300)});log.error?.('Unverified account warning failed:',error.message);}
     continue;
    }
    if(age<removeAfter||t-row.warned_at<noticeGap||row.remove_status==='removed'||!ready(row.remove_status,row.remove_attempts,row.removed_at))continue;
    work++;
    try{
     // Re-check right before deleting: the person may have verified or signed in a moment ago.
     const fresh=await firebase.getUser(user.uid).catch(error=>{if(error.code==='auth/user-not-found')return null;throw error;});
     if(!eligible(fresh)||normal(fresh.email)!==normal(row.email)){save(user.uid,user.email,{remove_status:'skipped',error:'Account changed before removal'});continue;}
     const name=fresh.displayName||profileName(fresh.uid),cc=await requester(fresh.uid,fresh.email);
     await removeLogin(fresh.uid,normal(fresh.email));
     save(fresh.uid,fresh.email,{remove_status:'removed',remove_attempts:(row.remove_attempts||0)+1,removed_at:t,error:null});removed++;
     try{await sendRemoved(fresh.email,{name,created:new Date(created),requester:cc&&cc.email!==normal(fresh.email)?cc:null});}
     catch(error){save(fresh.uid,fresh.email,{error:'Removed; notice failed: '+String(error.message).slice(0,250)});log.error?.('Unverified account removal notice failed:',error.message);}
    }catch(error){save(user.uid,user.email,{remove_status:'failed',remove_attempts:(row.remove_attempts||0)+1,removed_at:t,error:String(error.message).slice(0,300)});log.error?.('Unverified account removal failed:',error.message);}
   }
  }catch(error){log.error?.('Unverified account cleanup failed:',error.message);}
  finally{running=false;}
  return {warned,removed};
 }
 const timer=setInterval(run,intervalMs);timer.unref?.();
 const first=setTimeout(run,60000);first.unref?.();
 return {run,close(){closed=true;clearInterval(timer);clearTimeout(first);}};
}

// Deletes the Firebase login and its local links but keeps the employee profile (its login email is cleared
// so a new account can be created for it later in Processing).
export function createLoginRemover({db,directory,deleteLoginCredentials,onChange=()=>{}}){
 const exists=table=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
 return async(uid,email)=>{
  await directory.remove(uid);
  if(await directory.get(uid))throw Error('Firebase removal unconfirmed');
  await deleteLoginCredentials(uid,'unverified-cleanup');
  db.transaction(()=>{
   const link=exists('employee_accounts')&&db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(uid);
   if(link&&exists('pbb_employees')){
    const data=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data);let changed=false;
    data.employees=data.employees.map(p=>{if(p.id!==link.employee_id)return p;const next={...p};for(const key of ['loginId','username'])if(normal(next[key])===email){next[key]='';changed=true;}return next;});
    if(changed){data.revision++;data.updatedAt=new Date().toISOString();data.updatedBy='unverified-cleanup';db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(data));}
   }
   for(const table of ['employee_accounts','employee_link_attempts','notification_tokens','approval_push_outbox','hr_notification_messages','pbb_guest_sessions'])if(exists(table))db.prepare('DELETE FROM '+table+' WHERE uid=?').run(uid);
   if(exists('employee_account_creation'))db.prepare("UPDATE employee_account_creation SET status='unverified_removed',lease_until=0,updated_at=? WHERE uid=?").run(new Date().toISOString(),uid);
  })();
  onChange();
 };
}
