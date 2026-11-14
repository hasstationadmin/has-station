const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),crypto=require('node:crypto'),{Transform}=require('node:stream'),{pipeline}=require('node:stream/promises'),{reportMonth}=require('./hasReportCalendar');
const MAX_BYTES=50*1024*1024,MAX_FILES=5,RETENTION_MONTHS=2;
const AWAITING_FINANCE_DOWNLOAD='9999-12-31T23:59:59.999Z';
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
function expiry(date){const next=new Date(date),day=next.getUTCDate();next.setUTCDate(1);next.setUTCMonth(next.getUTCMonth()+RETENTION_MONTHS);next.setUTCDate(Math.min(day,new Date(Date.UTC(next.getUTCFullYear(),next.getUTCMonth()+1,0)).getUTCDate()));return next.toISOString();}
const submissionAccounts=Object.freeze(['MU','CI','YP','OPS','CBS']);
function submissionAccount(scope){
 if(!scope||scope.station==='HQ'||![scope.station,scope.account].every(value=>typeof value==='string'&&/^[A-Z0-9_-]{1,32}$/.test(value)))return null;
 if(scope.station==='LAX'&&submissionAccounts.includes(scope.account))return scope.account;
 return 's_'+Buffer.from(JSON.stringify([scope.station,scope.account])).toString('hex');
}
function attachmentTable(account){
 if(!submissionAccounts.includes(account)&&!/^s_[0-9a-f]+$/.test(account))fail('Submission dashboard is unavailable for this account.',403);
 return account.toLowerCase()+'_report_attachments';
}
function createAttachments({db,account='MU',root=process.env.HAS_REPORT_ATTACHMENTS_DIR||path.join(process.env.HAS_DATA_DIR||path.dirname(db.name),'report-attachments'),now=()=>new Date(),onChange=async()=>{}}){
 const table=attachmentTable(account);
 root=account==='MU'?path.resolve(root):path.resolve(root,account.startsWith('s_')?account:'LAX-'+account);const busy=new Set();let timer;
 db.exec(`CREATE TABLE IF NOT EXISTS ${table}(month TEXT NOT NULL,slot INTEGER NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,size INTEGER NOT NULL,uploaded_at TEXT NOT NULL,expires_at TEXT NOT NULL,uploaded_by TEXT NOT NULL,PRIMARY KEY(month,slot))`);
 // Keep the existing non-null expiry column so legacy attachment listings still work.
 db.transaction(()=>{
  const columns=db.pragma(`table_info(${table})`);
  if(!columns.some(column=>column.name==='finance_downloaded_at')){
   db.exec(`ALTER TABLE ${table} ADD COLUMN finance_downloaded_at TEXT`);
   db.prepare(`UPDATE ${table} SET expires_at=?`).run(AWAITING_FINANCE_DOWNLOAD);
  }
  if(!columns.some(column=>column.name==='downloaded_at')){
   db.exec(`ALTER TABLE ${table} ADD COLUMN downloaded_at TEXT`);
   db.exec(`UPDATE ${table} SET downloaded_at=finance_downloaded_at WHERE finance_downloaded_at IS NOT NULL`);
  }
 })();
 const file=id=>{if(!/^[a-f0-9-]{36}$/.test(id))fail('Invalid stored attachment.',500);return path.join(root,id)};
 const view=row=>row&&({slot:row.slot,id:row.id,name:row.name,size:row.size,uploadedAt:row.uploaded_at,downloadedAt:row.downloaded_at,expiresAt:row.finance_downloaded_at?row.expires_at:null});
 const slotNumber=(value,max=MAX_FILES)=>{const slot=Number(value);if(!Number.isInteger(slot)||slot<1||slot>max)fail('Choose one of the five attachment slots.');return slot};
 async function clean(){const expired=db.prepare(`SELECT * FROM ${table} WHERE expires_at<=?`).all(now().toISOString());for(const row of expired){await fsp.rm(file(row.id),{force:true});db.prepare(`DELETE FROM ${table} WHERE id=?`).run(row.id);}try{for(const name of await fsp.readdir(root)){if(!/^[a-f0-9-]{36}(?:\.part)?$/.test(name))continue;const target=path.join(root,name),stat=await fsp.stat(target);if(now().getTime()-stat.mtimeMs>86400000&&!db.prepare(`SELECT 1 FROM ${table} WHERE id=?`).get(name))await fsp.rm(target,{force:true})}}catch(error){if(error.code!=='ENOENT')throw error}return expired.length}
 function list(month){reportMonth(month);return {maxFiles:MAX_FILES,maxBytes:MAX_BYTES,retentionMonths:RETENTION_MONTHS,files:db.prepare(`SELECT * FROM ${table} WHERE month=? AND expires_at>? ORDER BY slot`).all(month,now().toISOString()).map(view)}}
 function get(month,slot){reportMonth(month);const row=db.prepare(`SELECT * FROM ${table} WHERE month=? AND slot=? AND expires_at>?`).get(month,slotNumber(slot,17),now().toISOString());if(!row)fail('This attachment is unavailable or has expired.',404);return {...view(row),path:file(row.id)}}
 function recordFinanceDownload(id,{fromOthers=false}={}){
  const at=now(),timestamp=at.toISOString();
  db.transaction(()=>{
   db.prepare(`UPDATE ${table} SET downloaded_at=? WHERE id=? AND downloaded_at IS NULL`).run(timestamp,id);
   if(fromOthers)db.prepare(`UPDATE ${table} SET finance_downloaded_at=?,expires_at=? WHERE id=? AND finance_downloaded_at IS NULL`).run(timestamp,expiry(at),id);
  })();
 }
 async function upload(month,slot,name,input,{length,actor='',validate=()=>{},managed=false}={}){
  reportMonth(month);slot=slotNumber(slot,managed?17:MAX_FILES);name=String(name||'').normalize('NFC').trim();if(!name||name.length>180||/[\x00-\x1f\x7f/\\]/.test(name))fail('Use a file name without slashes or control characters.');
  if(length!==undefined&&(!Number.isSafeInteger(length)||length<0))fail('Invalid file size.');if(length>MAX_BYTES)fail('Each attachment must be 50 MB or smaller.',413);
  const key=month+':'+slot;if(busy.has(key))fail('This attachment slot is updating. Please retry.',409);busy.add(key);const id=crypto.randomUUID(),temp=path.join(root,id+'.part');let committed=false,size=0;
  try{await fsp.mkdir(root,{recursive:true,mode:0o700});await onChange(month,actor);const limit=new Transform({transform(chunk,encoding,callback){size+=chunk.length;if(size>MAX_BYTES)callback(Object.assign(Error('Each attachment must be 50 MB or smaller.'),{status:413}));else callback(null,chunk)}});await pipeline(input,limit,fs.createWriteStream(temp,{flags:'wx',mode:0o600}));if(length!==undefined&&length!==size)fail('The upload was incomplete. Please retry.');validate();await fsp.rename(temp,file(id));validate();const previous=db.prepare(`SELECT id FROM ${table} WHERE month=? AND slot=?`).get(month,slot),at=now();db.prepare(`INSERT OR REPLACE INTO ${table}(month,slot,id,name,size,uploaded_at,expires_at,uploaded_by) VALUES(?,?,?,?,?,?,?,?)`).run(month,slot,id,name,size,at.toISOString(),AWAITING_FINANCE_DOWNLOAD,actor);committed=true;if(previous)await fsp.rm(file(previous.id),{force:true});await onChange(month,actor);return list(month)}finally{if(!committed){await fsp.rm(temp,{force:true});await fsp.rm(file(id),{force:true})}busy.delete(key)}
 }
 async function remove(month,slot,actor){reportMonth(month);slot=slotNumber(slot);const key=month+':'+slot;if(busy.has(key))fail('This attachment slot is updating. Please retry.',409);busy.add(key);try{const row=db.prepare(`SELECT * FROM ${table} WHERE month=? AND slot=?`).get(month,slot);if(!row)fail('Attachment not found.',404);await onChange(month,actor);await fsp.rm(file(row.id),{force:true});db.prepare(`DELETE FROM ${table} WHERE id=?`).run(row.id);return list(month)}finally{busy.delete(key)}}
 async function replaceManaged(month,slots,items,{actor='',validate=()=>{},commit=()=>{}}={}){
  reportMonth(month);if(!Array.isArray(slots)||slots.some(slot=>!Number.isInteger(slot)||slot<6||slot>17)||new Set(slots).size!==slots.length)fail('Invalid managed attachment slots.');
  if(!Array.isArray(items)||new Set(items.map(item=>item.slot)).size!==items.length||items.some(item=>!slots.includes(item.slot)))fail('Invalid managed attachments.');
  const lock=month+':managed';if(busy.has(lock))fail('This account is being sent. Please retry.',409);busy.add(lock);const prepared=[];let committed=false,previous=[];
  try{
   await fsp.mkdir(root,{recursive:true,mode:0o700});
   for(const item of items){const name=String(item.name||'').normalize('NFC').trim();if(!name||name.length>180||/[\x00-\x1f\x7f/\\]/.test(name))fail('Invalid attachment filename.');const id=crypto.randomUUID();prepared.push({...item,id,name});if(item.content)await fsp.writeFile(file(id),item.content,{flag:'wx',mode:0o600});else await fsp.copyFile(item.path,file(id),fs.constants.COPYFILE_EXCL);const stat=await fsp.stat(file(id));if(stat.size>MAX_BYTES)fail('Each attachment must be 50 MB or smaller.',413);prepared.at(-1).size=stat.size;}
   const at=now().toISOString();
   db.transaction(()=>{validate();for(const slot of slots){const old=db.prepare(`SELECT id FROM ${table} WHERE month=? AND slot=?`).get(month,slot);if(old)previous.push(old.id);db.prepare(`DELETE FROM ${table} WHERE month=? AND slot=?`).run(month,slot);}for(const item of prepared)db.prepare(`INSERT INTO ${table}(month,slot,id,name,size,uploaded_at,expires_at,uploaded_by) VALUES(?,?,?,?,?,?,?,?)`).run(month,item.slot,item.id,item.name,item.size,at,AWAITING_FINANCE_DOWNLOAD,actor);commit(prepared.map(item=>({slot:item.slot,id:item.id,name:item.name,uploadedAt:at})));})();committed=true;
   for(const id of previous)await fsp.rm(file(id),{force:true}).catch(error=>console.error('Replaced report attachment cleanup:',error.message));return list(month);
  }finally{if(!committed)for(const item of prepared)await fsp.rm(file(item.id),{force:true}).catch(()=>{});busy.delete(lock);}
 }
 function start(){void clean().catch(e=>console.error('Report attachment cleanup:',e.message));timer=setInterval(()=>void clean().catch(e=>console.error('Report attachment cleanup:',e.message)),3600000);timer.unref()}
 return {list,get,recordFinanceDownload,upload,remove,replaceManaged,clean,start,close(){clearInterval(timer)}};
}
function registerAttachments(app,{db,authorize,onChange,autoStart=true,root,now,accounts=['MU']}){
 const stores=new Map();
 const storeFor=account=>{
  if(!stores.has(account)){
   const store=createAttachments({db,account,root,now,onChange:(month,actor)=>onChange?.(month,actor,account)});
   stores.set(account,store);if(autoStart)store.start();
  }
  return stores.get(account);
 };
 for(const account of accounts)storeFor(account);
 const wrap=handler=>async(req,res)=>{
  try{
   const auth=authorize(req),account=submissionAccount(auth?.ctx?.scope);
   const store=account?storeFor(account):null;
   if(!store)fail('Submission dashboard is unavailable for this account.',403);
   await handler(req,res,store);
  }catch(error){
   if(!res.headersSent&&!res.destroyed)res.status(error.status||500).json({error:error.status?error.message:'Attachment request failed. Please retry.'});
  }
 };
 const base='/has-report-api/submission-pilot';
 const paths=suffix=>[base+'/:month/attachments'+suffix,base+'/:account/:month/attachments'+suffix];
 app.get(paths(''),wrap(async(req,res,store)=>res.json(store.list(req.params.month))));
 app.put(paths('/:slot'),wrap(async(req,res,store)=>{if(!req.is('application/octet-stream'))fail('Upload the original file as binary data.',415);let name;try{name=decodeURIComponent(req.get('X-Attachment-Name')||'')}catch{fail('Invalid file name.')}const result=await store.upload(req.params.month,req.params.slot,name,req,{length:req.get('Content-Length')===undefined?undefined:Number(req.get('Content-Length')),actor:String(req.reportUser.email||req.reportUser.uid),validate:()=>authorize(req)});res.json(result)}));
 app.get(paths('/:slot'),wrap(async(req,res,store)=>{const record=store.get(req.params.month,req.params.slot);res.type('application/octet-stream').attachment(record.name).set('X-Content-Type-Options','nosniff').set('Cache-Control','private, no-store');res.sendFile(record.path)}));
 app.delete(paths('/:slot'),wrap(async(req,res,store)=>res.json(await store.remove(req.params.month,req.params.slot,String(req.reportUser.email||req.reportUser.uid)))));

 return {...stores.get('MU'),close(){for(const store of stores.values())store.close()}};

}
module.exports={createAttachments,registerAttachments,MAX_BYTES,MAX_FILES,expiry,submissionAccounts,submissionAccount,attachmentTable};
