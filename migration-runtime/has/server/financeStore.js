const {dailyActivityApplies}=require('./reportApplicability');
const {randomUUID,createHash}=require('node:crypto');
const TYPES=['wwh','da','rechargeable'];
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
function openFinanceStore(db,{now=()=>new Date()}={}){
 db.exec(`CREATE TABLE IF NOT EXISTS finance_submissions (
 id TEXT PRIMARY KEY, station TEXT NOT NULL, account TEXT NOT NULL, month TEXT NOT NULL, kind TEXT NOT NULL,
 version INTEGER NOT NULL, submitted_by TEXT NOT NULL, submitted_at TEXT NOT NULL, source_revision INTEGER NOT NULL,
 snapshot TEXT NOT NULL, UNIQUE(station,account,month,kind,version));
 CREATE TABLE IF NOT EXISTS finance_files (
 id TEXT PRIMARY KEY, submission_id TEXT NOT NULL REFERENCES finance_submissions(id), category TEXT NOT NULL,
 name TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, sha256 TEXT NOT NULL, content BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS finance_file_downloads (
 file_id TEXT PRIMARY KEY REFERENCES finance_files(id) ON DELETE CASCADE, downloaded_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS finance_files_submission ON finance_files(submission_id);
 CREATE TABLE IF NOT EXISTS finance_review_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, submission_id TEXT NOT NULL REFERENCES finance_submissions(id),
 status TEXT NOT NULL, reviewer TEXT NOT NULL, at TEXT NOT NULL, notes TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS finance_reviews_submission ON finance_review_events(submission_id,id);
 CREATE TABLE IF NOT EXISTS finance_requirements (
 station TEXT NOT NULL, account TEXT NOT NULL, month TEXT NOT NULL, kind TEXT NOT NULL,
 required INTEGER, due_date TEXT, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL,
 PRIMARY KEY(station,account,month,kind));`);
 db.exec(`CREATE TABLE IF NOT EXISTS finance_submission_withdrawals(id INTEGER PRIMARY KEY AUTOINCREMENT,submission_id TEXT NOT NULL UNIQUE REFERENCES finance_submissions(id),actor TEXT NOT NULL,at TEXT NOT NULL);`);
 const withdrawn=id=>Boolean(db.prepare('SELECT 1 FROM finance_submission_withdrawals WHERE submission_id=?').get(id));
 function withdraw(id,user){return db.transaction(()=>{const row=db.prepare('SELECT id FROM finance_submissions WHERE id=?').get(id);if(!row)fail('Submission not found.',404);if(db.prepare('SELECT status FROM finance_review_events WHERE submission_id=? ORDER BY id DESC LIMIT 1').get(id)?.status==='reviewed')fail('Finance has reviewed this report. Its submission is locked.',409);if(!withdrawn(id))db.prepare('INSERT INTO finance_submission_withdrawals(submission_id,actor,at) VALUES(?,?,?)').run(id,user,now().toISOString());return {ok:true};})();}
 const args=(s,m,k)=>[s.station,s.account,m,k];
 const generatedName=(file,id)=>{if(!file||file.category!=='generated')return file;const source=db.prepare('SELECT station,account,month,kind FROM finance_submissions WHERE id=?').get(id||file.submission_id);return source?{...file,name:require('../public/report-filename')(source,source.kind,source.month)||file.name}:file;};
 const fileMeta=id=>db.prepare('SELECT f.id,f.category,f.name,f.mime,f.bytes,f.sha256,d.downloaded_at AS downloadedAt FROM finance_files f LEFT JOIN finance_file_downloads d ON d.file_id=f.id WHERE f.submission_id=? ORDER BY f.rowid').all(id).map(file=>generatedName(file,id));
 function version(row){if(!row)return null;const history=db.prepare('SELECT status,reviewer,at,notes FROM finance_review_events WHERE submission_id=? ORDER BY id').all(row.id),review=history.at(-1);return {id:row.id,number:row.version,reportingPeriod:JSON.parse(row.snapshot).reportingPeriod||null,submittedBy:row.submitted_by,submittedAt:row.submitted_at,sourceRevision:row.source_revision,status:review?.status||'pending',reviewed:review?.status==='reviewed',reviewedBy:review?.reviewer||'',reviewedAt:review?.at||null,notes:review?.notes||'',history,files:fileMeta(row.id)};}
 function requirement(s,m,k){if(k==='da'&&!dailyActivityApplies(s))return {required:false,dueDate:null,configured:true,applicable:false};const row=db.prepare('SELECT required,due_date FROM finance_requirements WHERE station=? AND account=? AND month=? AND kind=?').get(...args(s,m,k));return {required:row?row.required===null?null:Boolean(row.required):k==='rechargeable'?null:true,dueDate:row?.due_date||null,configured:Boolean(row)};}
 function report(s,m,k){if(k==='da'&&!dailyActivityApplies(s))return {kind:k,month:m,...requirement(s,m,k),versions:[]};const rows=db.prepare('SELECT * FROM finance_submissions WHERE station=? AND account=? AND month=? AND kind=? AND NOT EXISTS(SELECT 1 FROM finance_submission_withdrawals w WHERE w.submission_id=finance_submissions.id) ORDER BY version').all(...args(s,m,k));return {kind:k,month:m,...requirement(s,m,k),versions:rows.map(version)};}
 function status(r){if(r.versions.at(-1)?.status==='revision-requested')return 'revision-requested';if(r.versions.length)return 'submitted';return r.required===false?'not-applicable':'pending'}
 function overall(reports){if(TYPES.some(k=>reports[k].versions.at(-1)?.status==='revision-requested'))return 'revision-requested';const required=TYPES.map(k=>reports[k]).filter(r=>r.required!==false);return required.length&&required.every(r=>r.versions.length>0)?'submitted':'pending'}
 function add(s,m,k,capture,user,files=[]){return db.transaction(()=>{
  const latest=db.prepare('SELECT version FROM finance_submissions WHERE station=? AND account=? AND month=? AND kind=? ORDER BY version DESC LIMIT 1').get(...args(s,m,k));
  const id=randomUUID(),at=now().toISOString(),number=(latest?.version||0)+1;
  db.prepare('INSERT INTO finance_submissions VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,s.station,s.account,m,k,number,user,at,capture.revision,JSON.stringify(capture.snapshot));
  const all=[{category:'generated',name:require('../public/report-filename')(s,k,m),mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',content:capture.file},...files];
  for(const file of all){const bytes=Buffer.from(file.content);db.prepare('INSERT INTO finance_files VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),id,file.category,file.name,file.mime,bytes.length,createHash('sha256').update(bytes).digest('hex'),bytes);}
  return version(db.prepare('SELECT * FROM finance_submissions WHERE id=?').get(id));
 })();}
 function review(id,status,notes,user,expectedEvent){if(withdrawn(id))fail('This submission was cancelled. Refresh the report list.',409);if(!['pending','reviewed','revision-requested'].includes(status))fail('Choose a valid review status.');if(typeof notes!=='string'||notes.length>2000)fail('Review notes must be 2,000 characters or fewer.');if(status==='revision-requested'&&!notes.trim())fail('Add a note explaining the requested revision.');return db.transaction(()=>{const row=db.prepare('SELECT * FROM finance_submissions WHERE id=?').get(id);if(!row)fail('Submission not found.',404);const current=db.prepare('SELECT COUNT(*) AS count FROM finance_review_events WHERE submission_id=?').get(id).count;if(expectedEvent!==current)fail('This review changed. Reload before saving.',409);db.prepare('INSERT INTO finance_review_events(submission_id,status,reviewer,at,notes) VALUES(?,?,?,?,?)').run(id,status,user,now().toISOString(),notes.trim());return version(row);})();}
 function configure(s,m,rules,user){if(!dailyActivityApplies(s))rules={...rules,da:{required:false,dueDate:null}};for(const k of TYPES){const rule=rules[k];if(!rule||![true,false].includes(rule.required))fail('Choose Required or Not applicable for every report.');if(rule.dueDate!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(rule.dueDate)||Number.isNaN(Date.parse(rule.dueDate))||new Date(rule.dueDate).toISOString().slice(0,10)!==rule.dueDate))fail('Choose a valid deadline.');}db.transaction(()=>{for(const k of TYPES)db.prepare('INSERT OR REPLACE INTO finance_requirements VALUES(?,?,?,?,?,?,?,?)').run(...args(s,m,k),Number(rules[k].required),rules[k].dueDate,user,now().toISOString());})();}
 function recordDownload(id){
  db.prepare('INSERT OR IGNORE INTO finance_file_downloads(file_id,downloaded_at) VALUES(?,?)').run(id,now().toISOString());
 }
 return {withdraw,withdrawn,recordDownload,report,status,overall,add,review,configure,requirement,version,submission:id=>db.prepare('SELECT * FROM finance_submissions WHERE id=?').get(id),file:id=>generatedName(db.prepare('SELECT * FROM finance_files WHERE id=?').get(id))};
}
module.exports={openFinanceStore,TYPES,fail};
