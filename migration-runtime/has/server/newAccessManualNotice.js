const crypto=require('node:crypto');
const exists=db=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE name='new_access_manual_notices'").get();
const pending=r=>r?.automation?.status==='manual'&&r.status==='pending';
function createManualNotices({employees,now=()=>new Date(),push=require('./approvalPush').getPushService(employees.db)}){
 const db=employees.db;
 db.exec(`CREATE TABLE IF NOT EXISTS new_access_manual_notices(id TEXT PRIMARY KEY,request_id TEXT NOT NULL,uid TEXT NOT NULL,stage TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,at TEXT NOT NULL,read_at TEXT,UNIQUE(request_id,uid,stage));`);
 const record=id=>{const row=db.prepare('SELECT data FROM new_access_requests WHERE id=?').get(id);return row?JSON.parse(row.data):null;};
 const ownerIds=()=>{const people=(employees.getAll?.()||employees.get()).employees;return new Set(people.filter(row=>!row.mergedInto&&!row.accountDisabled&&require('./serverOwners').isOwner(row.loginId)).map(row=>row.id));};
 const stage=r=>r.automation.at||'manual';
 if(push)push.resolvers.set('new_access_manual',(uid,id)=>{
  const r=record(id),link=db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(uid);
  return pending(r)&&link&&ownerIds().has(link.employee_id)?{stage:stage(r)}:null;
 });
 function tick(){db.transaction(()=>{
  const owners=ownerIds(),links=db.prepare('SELECT uid,employee_id FROM employee_accounts').all().filter(link=>owners.has(link.employee_id));
  for(const row of db.prepare('SELECT data FROM new_access_requests').all()){
   const r=JSON.parse(row.data);if(!pending(r))continue;
   const title='New Access · Manual creation required',fields=r.fields||{},reason=String(r.automation.reason||'Automatic processing could not continue. Review this request before creating the account.');
   const body=[fields.name||'Employee',`${fields.station||r.employee?.station||''} / ${fields.account||r.employee?.account||''}`,reason].join(' · ').slice(0,1500);
   for(const {uid} of links){
    const id=crypto.createHash('sha256').update(JSON.stringify([r.id,uid,stage(r)])).digest('hex');
    db.prepare('INSERT OR IGNORE INTO new_access_manual_notices VALUES(?,?,?,?,?,?,?,NULL)').run(id,r.id,uid,stage(r),title,body,now().toISOString());
    push?.enqueue('new_access_manual',r.id,stage(r),uid,{notificationKey:'has_approval',type:'approval_required',source:'has_form',requestId:r.id,approvalStage:stage(r),title,body,url:'/has-form?request='+encodeURIComponent(r.id),station:fields.station||r.employee?.station||'',account:fields.account||r.employee?.account||''});
   }
  }
 })();}
 return {tick,close(){push?.resolvers.delete('new_access_manual');}};
}
function notices(db,uid){if(!exists(db))return [];return db.prepare('SELECT n.id,n.request_id AS requestId,n.title,n.body,n.at,n.read_at AS readAt FROM new_access_manual_notices n JOIN new_access_requests r ON r.id=n.request_id WHERE n.uid=? ORDER BY n.at DESC LIMIT 100').all(uid).filter(n=>{
 const row=db.prepare('SELECT r.data FROM new_access_requests r JOIN new_access_manual_notices n ON n.request_id=r.id WHERE n.id=?').get(n.id);return row&&pending(JSON.parse(row.data));
}).map(({requestId,...row})=>({...row,url:'/has-form?request='+encodeURIComponent(requestId)}));}
function markRead(db,uid,ids,at){if(!exists(db))return;for(const id of ids)db.prepare('UPDATE new_access_manual_notices SET read_at=? WHERE uid=? AND id=?').run(at,uid,id);}
module.exports={createManualNotices,notices,markRead};

