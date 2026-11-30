// Automatic reminders for people who received a Welcome Email but never verified their email.
// Reminder 1: 2 days after the latest Welcome Email. Reminder 2: 5 days after it, and at least
// 2 days after reminder 1. Sent only during Los Angeles working hours, a few per run.
const DAY=86400000;
export function createWelcomeReminders({db,firebase,send,blocked=()=>false,now=Date.now,intervalMs=15*60000,batch=15,timeZone='America/Los_Angeles',hours=[9,17],log=console}){
 db.exec(`CREATE TABLE IF NOT EXISTS account_welcome_reminders(uid TEXT NOT NULL,stage INTEGER NOT NULL,status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL,PRIMARY KEY(uid,stage))`);
 const workingHours=()=>{const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric',hourCycle:'h23'}).format(new Date(now())));return hour>=hours[0]&&hour<hours[1];};
 const record=db.prepare(`INSERT INTO account_welcome_reminders(uid,stage,status,attempts,at) VALUES(?,?,?,1,?)
  ON CONFLICT(uid,stage) DO UPDATE SET status=excluded.status,attempts=account_welcome_reminders.attempts+1,at=excluded.at`);
 function due(){
  const rows=db.prepare(`SELECT w.uid,w.email,max(w.sent_at) sent_at,
    (SELECT status FROM account_welcome_reminders r WHERE r.uid=w.uid AND r.stage=1) s1,(SELECT at FROM account_welcome_reminders r WHERE r.uid=w.uid AND r.stage=1) a1,(SELECT attempts FROM account_welcome_reminders r WHERE r.uid=w.uid AND r.stage=1) n1,
    (SELECT status FROM account_welcome_reminders r WHERE r.uid=w.uid AND r.stage=2) s2,(SELECT at FROM account_welcome_reminders r WHERE r.uid=w.uid AND r.stage=2) a2,(SELECT attempts FROM account_welcome_reminders r WHERE r.uid=w.uid AND r.stage=2) n2
   FROM account_welcome_mail w WHERE w.status='sent' AND w.sent_at IS NOT NULL GROUP BY w.uid`).all();
  const out=[],t=now();
  for(const row of rows){
   const age=t-Date.parse(row.sent_at);if(!(age>=2*DAY&&age<30*DAY))continue;
   // A failed attempt is retried after 6 hours, at most 3 times per stage.
   const ready=(status,at,attempts)=>!status||status==='failed'&&attempts<3&&t-at>=6*3600000;
   if(row.s1!=='sent'){if(ready(row.s1,row.a1,row.n1))out.push({...row,stage:1});continue;}
   if(age>=5*DAY&&t-row.a1>=2*DAY&&row.s2!=='sent'&&ready(row.s2,row.a2,row.n2))out.push({...row,stage:2});
  }
  return out;
 }
 let running=false,closed=false;
 async function run(){
  if(running||closed||!workingHours())return {sent:0};
  running=true;let sent=0;
  try{
   const candidates=due();
   for(let i=0;i<candidates.length&&sent<batch&&!closed;i+=100){
    const chunk=candidates.slice(i,i+100),found=new Map((await firebase.getUsers(chunk.map(row=>({uid:row.uid})))).users.map(user=>[user.uid,user]));
    for(const row of chunk){
     if(sent>=batch||closed)break;
     const user=found.get(row.uid);
     // Verified, gone, disabled or changed accounts never get a reminder; nothing is recorded so a
     // later Welcome Email (new uid or sent_at) is handled normally.
     if(!user||user.disabled||user.emailVerified||String(user.email||'').toLowerCase()!==String(row.email).toLowerCase()||blocked({uid:user.uid,email:user.email}))continue;
     try{await send(user.email,{reminder:true});record.run(row.uid,row.stage,'sent',now());sent++;}
     catch{record.run(row.uid,row.stage,'failed',now());log.error('Welcome reminder delivery failed',{stage:row.stage});}
    }
   }
   if(sent)log.log('Welcome reminders sent:',sent);
   return {sent};
  }finally{running=false;}
 }
 const timer=setInterval(()=>{void run().catch(()=>log.error('Welcome reminder run failed'));},intervalMs);timer.unref?.();
 return {run,due,close(){closed=true;clearInterval(timer);}};
}
