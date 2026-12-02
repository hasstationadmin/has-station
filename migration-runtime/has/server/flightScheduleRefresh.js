const crypto=require('node:crypto'),clock=require('./flightScheduleTime');
function create({db,read,now,lookup,authorize,publish}){
 const jobs=new Map();let running=false,lastStarted=0;
 db.exec('CREATE TABLE IF NOT EXISTS has_flight_schedule_refresh_audit(id TEXT PRIMARY KEY,at TEXT NOT NULL,actor TEXT NOT NULL,data TEXT NOT NULL)');
 function start(user,query,home){
  const allowed=authorize(user,query,home);if(!allowed.length)throw Object.assign(Error('No permitted flights to update.'),{status:403});
  if(running||Date.now()-lastStarted<60000)throw Object.assign(Error('An update is running or just finished. Please try again in a minute.'),{status:429});
  for(const [id,job] of jobs)if(Date.now()-job.created>3600000)jobs.delete(id);
  const pairs=read().pairs.filter(p=>allowed.some(a=>a.station===p.station&&a.account===p.account));
  const items=pairs.flatMap(p=>['inbound','outbound'].filter(leg=>p[leg]?.flightNo).map(leg=>({id:p.id,station:p.station,account:p.account,leg,before:structuredClone(p[leg])})));
  const job={id:crypto.randomUUID(),owner:user.uid||user.email,created:Date.now(),state:'running',total:items.length,completed:0,updated:0,unchanged:0,failed:0,conflicts:0,results:[]};jobs.set(job.id,job);running=true;lastStarted=Date.now();
  void (async()=>{
   let index=0;const results=[];
   await Promise.all(Array.from({length:3},async()=>{while(index<items.length){const item=items[index++];try{results.push({...item,value:await lookup({flightNo:item.before.flightNo,station:item.station,leg:item.leg,now:now()})});}catch{job.failed++;job.results.push({flightNo:item.before.flightNo,station:item.station,status:'unavailable'});}job.completed++;}}));
   try{
    const permitted=authorize(user,query,home);
    db.transaction(()=>{
     const current=read(),changes=[];
     for(const item of results){
      const pair=current.pairs.find(p=>p.id===item.id&&p.station===item.station&&p.account===item.account);
      if(!permitted.some(a=>a.station===item.station&&a.account===item.account)||!pair||JSON.stringify(pair[item.leg])!==JSON.stringify(item.before)){job.conflicts++;continue;}
      const v=item.value;if(!v?.time||!/^\d{4}-\d{2}-\d{2}$/.test(v.date||'')){job.failed++;continue;}
      const key=clock.daylight(v.date,item.station)?'daylightTime':'standardTime',next={...pair[item.leg],[key]:clock.normalize(v.time)};
      if(v.aircraftType&&/^[A-Z0-9 /+().-]{1,40}$/.test(v.aircraftType))next.aircraftType=v.aircraftType;
      if(JSON.stringify(next)===JSON.stringify(pair[item.leg])){job.unchanged++;continue;}
      changes.push({station:item.station,account:item.account,flightNo:item.before.flightNo,leg:item.leg,before:pair[item.leg],after:next,source:v.source,sourceUrl:v.sourceUrl,sourceDate:v.date});pair[item.leg]=next;job.updated++;
     }
     if(changes.length){current.revision++;current.updatedAt=now().toISOString();current.updatedBy=user.email;db.prepare('UPDATE has_pbb_schedule SET data=? WHERE singleton=1').run(JSON.stringify(current));db.prepare('INSERT INTO has_flight_schedule_refresh_audit VALUES(?,?,?,?)').run(job.id,current.updatedAt,user.email||user.uid,JSON.stringify(changes));}
    })();job.state='complete';publish();
   }catch{job.state='failed';job.error='Update could not be saved. Existing schedule was preserved.';job.updated=0;}
  })().finally(()=>{running=false;});return view(job);
 }
 function view(j){return {id:j.id,state:j.state,total:j.total,completed:j.completed,updated:j.updated,unchanged:j.unchanged,failed:j.failed,conflicts:j.conflicts,error:j.error};}
 function status(user,id,query,home){authorize(user,query,home);const job=jobs.get(id);if(!job||job.owner!==(user.uid||user.email))throw Object.assign(Error('Update not found.'),{status:404});return view(job);}
 return {start,status};
}
module.exports={create};
