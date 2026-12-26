// Phone notifications for Jet Bridge checklists that were left without a signature.
// The person who opened a role is reminded 30 minutes after STA / STD and again after 2 hours.
// When nobody opened the other role, the Supervisors of the responsible account hear about it after 1 hour.
const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions');
const {submitDelay}=require('./pbbSubmitDelay'),opDates=require('./pbbOperationDate');
const SOURCE='pbb_sign',ROLES=['driver','spotter'],AUTO='configured-ops-arrival';
// Minutes after STA / STD. Older flights are left alone, so a restart never reports past days.
const OWNER_AT=[30,120],TEAM_AT=60,UNTIL=360,IDLE_MINUTES=15;
const titles={arrival:'Arrival',departure:'Departure','tow-off':'Tow Off','tow-in':'Tow In'};
function createSignReminder({db,employees,schedule,flightOff,flightExtra,opsDuty,push,now=()=>new Date(),intervalMs=60000}){
 const moveOf=r=>r.movement||r.type||'arrival',flightOf=r=>[r.station,r.account,r.date,moveOf(r),r.flightNo].join('/');
 const signed=(r,role)=>!!r.signatures?.[role],label=role=>role==='driver'?'Driver':'Spotter';
 const read=id=>{const row=db.prepare('SELECT data FROM has_pbb_records WHERE id=?').get(id);return row?JSON.parse(row.data):null;};
 const people=()=>(employees.getAll||employees.get).call(employees).employees||[];
 const uidsOf=id=>employees.db.prepare('SELECT uid FROM employee_accounts WHERE employee_id=?').all(id).map(row=>row.uid);
 // Minutes since the flight's scheduled time. A tow or an unscheduled flight has none: count from when the checklist was opened.
 function minutesLate(r,at,pairs){
  const scheduled=/^tow-/.test(moveOf(r))?null:submitDelay(r,at.toISOString(),pairs);
  return scheduled?scheduled.delayMinutes:Math.round((+at-Date.parse(r.createdAt))/60000);
 }
 // Who answers for a role: LAX/OPS for the parts it does, otherwise the airline account.
 const teamOf=(r,role)=>opsDuty.roles(r).includes(role)?opsDuty.OPS:{station:r.station,account:r.account};
 function managers(scope){
  const staff=people().filter(e=>!e.mergedInto&&!e.accountDisabled&&!e.accountStatusPending&&groups.belongs(e,scope)),titled=list=>staff.filter(e=>list.includes(positions.normalize(e.position)));
  const supervisors=titled(['Senior Supervisor','Supervisor']);return supervisors.length?supervisors:titled(['Business Manager']);
 }
 const recipients={
  owner:(r,role)=>!signed(r,role)&&r.owners?.[role]?[r.owners[role]]:[],
  team:(r,role)=>!signed(r,role)&&!r.owners?.[role]?managers(teamOf(r,role)).map(e=>e.id):[]
 };
 const covered=r=>db.prepare('SELECT data FROM has_pbb_records WHERE station=? AND account=? AND date=?').all(r.station,r.account,r.date).map(row=>JSON.parse(row.data)).some(x=>x.completedAt&&flightOf(x)===flightOf(r));
 // Checked again right before sending: signed, taken over, reset or completed in the meantime means no message.
 push.resolvers.set(SOURCE,(uid,key)=>{
  const [id,run,role,kind,step]=key.split('|'),r=read(id),link=employees.db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(uid);
  if(!r||r.completedAt||(r.resetToken||'')!==run||!link||!recipients[kind]?.(r,role).includes(link.employee_id)||kind==='team'&&covered(r))return null;
  return {stage:step};
 });
 function send(r,role,kind,step){
  const flight=r.flightNo+' '+(titles[moveOf(r)]||''),place=r.bridge+' at Gate '+r.gate,key=[r.id,r.resetToken||'',role,kind,step].join('|'),scope=teamOf(r,role);
  const title=(kind==='owner'?'PBB not signed · ':'PBB signature missing · ')+flight;
  const body=kind==='owner'?`Your ${label(role)} checklist for ${place} is still open. Finish it and sign.`:`No ${label(role)} has signed ${place} (${r.station}/${r.account}, ${r.date}).`;
  for(const employeeId of recipients[kind](r,role))for(const uid of uidsOf(employeeId))push.enqueue(SOURCE,key,step,uid,{notificationKey:SOURCE,type:SOURCE,source:SOURCE,requestId:key,approvalStage:step,title,body,url:kind==='owner'?'/has-pbb.html':'/has-pbb-dashboard.html',station:scope.station,account:scope.account});
 }
 function tick(){
  const at=now(),today=opDates.localDate(at),from=opDates.shiftDate(today,-1),to=opDates.shiftDate(today,1);
  const records=db.prepare('SELECT data FROM has_pbb_records WHERE date BETWEEN ? AND ?').all(from,to).map(row=>JSON.parse(row.data));
  const open=records.filter(r=>!r.completedAt&&!r.backfill);if(!open.length)return;
  const done=new Set(records.filter(r=>r.completedAt).map(flightOf)),off=flightOff.keys(from,to),weekly=schedule().pairs,extra=flightExtra.list(weekly,from,to).map(flightExtra.pair),told=new Set();
  for(const r of open){
   if(off.has(flightOff.key({...r,type:moveOf(r)})))continue;
   const late=minutesLate(r,at,[...extra.filter(pair=>(pair.inbound.dates||pair.outbound.dates)[0]===r.date),...weekly]);
   if(!(late>=OWNER_AT[0]&&late<UNTIL)||+at-Date.parse(r.updatedAt||r.createdAt)<IDLE_MINUTES*60000)continue;
   for(const role of ROLES){
    if(signed(r,role))continue;
    if(r.owners?.[role]){send(r,role,'owner',late>=OWNER_AT[1]?'second':'first');continue;}
    // One message per flight and role, and only when the other half was done.
    const other=role==='driver'?'spotter':'driver',flight=flightOf(r)+'/'+role;
    if(late<TEAM_AT||done.has(flightOf(r))||told.has(flight)||!signed(r,other)||r.signatures[other].source===AUTO)continue;
    told.add(flight);send(r,role,'team','missing');
   }
  }
 }
 const timer=intervalMs?setInterval(()=>{try{tick();}catch(error){console.error('PBB signature reminders:',error.message);}},intervalMs):null;timer?.unref();
 return {tick,close(){clearInterval(timer);push.resolvers.delete(SOURCE);}};
}
module.exports={createSignReminder};
