'use strict';
// Aggregate figures for the HAS-Station presentation page. Only counts leave the server:
// no names, email addresses or user ids are returned.
const DAY=86400000;
const LOGIN_ACTIONS=['passkey_registered','passkey_login','passkey_verified','totp_verified','recovery_code_used','recovery_completed'];
const laDay=value=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(value);
const normal=value=>String(value||'').trim().toLowerCase();
const stationOf=value=>String(value||'').trim().toUpperCase()||'Unassigned';

function createPresentationStats({employees,passkeys,pbbDb,now=()=>Date.now()}){
 const hasTable=(db,name)=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
 const resolve=id=>employees.resolveId?.(id)||id;

 function users(at){
  const db=employees.db;
  const snapshot=hasTable(db,'admin_directory_snapshot')?db.prepare('SELECT data,synced_at FROM admin_directory_snapshot WHERE id=1').get():null;
  const accounts=snapshot?JSON.parse(snapshot.data).filter(user=>!user.disabled):[];
  const people=(employees.getAll?.()||employees.get()).employees.filter(person=>!person.mergedInto);
  const byId=new Map(people.map(person=>[person.id,person]));
  const byLogin=new Map();
  for(const person of people)for(const value of new Set([person.loginId,person.email,person.companyEmail,person.username].map(normal).filter(Boolean)))byLogin.set(value,byLogin.has(value)?null:person);
  const links=new Map((hasTable(db,'employee_accounts')?db.prepare('SELECT uid,employee_id FROM employee_accounts').all():[]).map(row=>[row.uid,resolve(row.employee_id)]));
  const security=passkeys.db,last=new Map();
  const seen=(uid,time)=>{if(time>(last.get(uid)||0))last.set(uid,time);};
  if(hasTable(security,'passkey_audit'))for(const row of security.prepare(`SELECT uid,MAX(at) at FROM passkey_audit WHERE action IN (${LOGIN_ACTIONS.map(()=>'?').join(',')}) GROUP BY uid`).all(...LOGIN_ACTIONS))seen(row.uid,row.at);
  if(hasTable(security,'passkey_credentials'))for(const row of security.prepare('SELECT uid,MAX(last_used) at FROM passkey_credentials GROUP BY uid').all())seen(row.uid,row.at||0);
  const totals={registered:0,usedOnce:0,neverUsed:0,active24h:0,active7d:0,active30d:0};
  const stations=new Map(),weeks=new Map();
  const weekStart=at-12*7*DAY;
  for(const account of accounts){
   const person=byId.get(links.get(account.uid))||byLogin.get(normal(account.email))||null;
   const station=stationOf(person?.station);
   const lastSeen=Math.max(last.get(account.uid)||0,Date.parse(account.lastSignInTime||'')||0);
   const used=lastSeen>0,age=at-lastSeen;
   const row=stations.get(station)||{station,registered:0,usedOnce:0,active7d:0};stations.set(station,row);
   totals.registered++;row.registered++;
   if(used){totals.usedOnce++;row.usedOnce++;}else totals.neverUsed++;
   if(used&&age<=DAY)totals.active24h++;
   if(used&&age<=7*DAY){totals.active7d++;row.active7d++;}
   if(used&&age<=30*DAY)totals.active30d++;
   const created=Date.parse(account.createdAt||'');
   if(created){const week=Math.max(0,Math.floor((created-weekStart)/(7*DAY)));weeks.set(week,(weeks.get(week)||0)+1);}
  }
  // Cumulative registered accounts at the end of each of the last 12 weeks.
  const growth=[];let running=0;
  for(const [week,count] of weeks)if(week===0)running+=count;
  for(let week=1;week<=12;week++){running+=weeks.get(week)||0;growth.push({weekEnding:laDay(weekStart+week*7*DAY),registered:running});}
  return {...totals,directorySyncedAt:snapshot?.synced_at?new Date(snapshot.synced_at).toISOString():null,byStation:[...stations.values()].sort((a,b)=>b.registered-a.registered||a.station.localeCompare(b.station)),growth};
 }

 function pbb(at){
  const empty={total:0,people:0,last30d:0,byStation:[],daily:[],today:{started:0,completed:0,byStation:[]}};
  if(!pbbDb)return empty;
  const result={...empty};
  if(hasTable(pbbDb,'employee_pbb_history')){
   const cycle="record_id||'|'||reset_token";
   result.total=pbbDb.prepare(`SELECT COUNT(DISTINCT ${cycle}) n FROM employee_pbb_history`).get().n;
   result.people=new Set(pbbDb.prepare('SELECT DISTINCT employee_id id FROM employee_pbb_history').all().map(row=>resolve(row.id))).size;
   const since=new Date(at-30*DAY).toISOString();
   const recent=new Map();
   for(const row of pbbDb.prepare(`SELECT ${cycle} cycle,station,MIN(at) at FROM employee_pbb_history GROUP BY cycle,station`).all()){
    const station=stationOf(row.station),entry=recent.get(station)||{station,total:0,last30d:0,lastAt:null};recent.set(station,entry);
    entry.total++;if(!entry.lastAt||row.at>entry.lastAt)entry.lastAt=row.at;
    if(row.at>=since)entry.last30d++;
   }
   result.byStation=[...recent.values()].sort((a,b)=>b.total-a.total||a.station.localeCompare(b.station));
   const days=new Map();for(let i=29;i>=0;i--)days.set(laDay(at-i*DAY),0);
   for(const row of pbbDb.prepare(`SELECT ${cycle} cycle,MIN(at) at FROM employee_pbb_history WHERE at>=? GROUP BY cycle`).all(since)){const day=laDay(Date.parse(row.at));if(days.has(day)){days.set(day,days.get(day)+1);result.last30d++;}}
   result.daily=[...days].map(([date,checklists])=>({date,checklists}));
  }
  if(hasTable(pbbDb,'has_pbb_records')){
   const today=new Map();
   for(const row of pbbDb.prepare('SELECT station,data FROM has_pbb_records WHERE date=?').all(laDay(at))){
    const station=stationOf(row.station),entry=today.get(station)||{station,started:0,completed:0};today.set(station,entry);
    let completed=false;try{completed=!!JSON.parse(row.data).completedAt;}catch{}
    entry.started++;result.today.started++;if(completed){entry.completed++;result.today.completed++;}
   }
   result.today.byStation=[...today.values()].sort((a,b)=>b.started-a.started);
  }
  return result;
 }

 return {snapshot(){const at=now();return {generatedAt:new Date(at).toISOString(),users:users(at),pbb:pbb(at)};}};
}

function registerPresentationStats(app,options){
 const stats=createPresentationStats(options);
 const isOwner=options.isOwner||require('./serverOwners').isOwner;
 app.get('/presentation-api/stats',(req,res)=>{
  res.set('Cache-Control','private, no-store');
  if(!req.loginUser||!isOwner(req.loginUser))return res.status(403).json({error:'Only the system owner can view presentation figures.'});
  try{res.json(stats.snapshot());}catch(error){console.error('Presentation stats failed:',String(error.message).slice(0,200));res.status(503).json({error:'Figures are temporarily unavailable.'});}
 });
 return stats;
}

module.exports={createPresentationStats,registerPresentationStats};
