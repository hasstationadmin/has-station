const {createHash}=require('node:crypto');
const {fail}=require('./financeStore');
const {cumulative,inputWithinPeriod}=require('./financeCumulative');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function flatten(value,prefix='',out={}){
 if(value&&typeof value==='object'){
  const entries=Object.entries(value);
  for(const [key,item] of entries)flatten(item,prefix?prefix+'.'+key:key,out);
 }else out[prefix]=value??null;
 return out;
}
function difference(before,after){const a=flatten(before),b=flatten(after);return [...new Set([...Object.keys(a),...Object.keys(b)])].filter(key=>!same(a[key]??null,b[key]??null)).map(field=>({field,before:a[field]??null,after:b[field]??null}));}
function inputs(data){return Object.fromEntries(['values','formats','extraRows','entries','roleLabels','dayFlights','scheduledTimes','dayScheduledTimes','summaryFormats','cleared'].filter(key=>key in data).map(key=>[key,data[key]]));}
function visible(snapshot){if(!snapshot.cells)return inputs(snapshot);const cells={};for(const [address,cell] of Object.entries(snapshot.cells))cells[address]=cell.formula?snapshot.calculated?.[address]??cell.value:cell.value;return {cells,formats:snapshot.formats||{},layout:snapshot.days||[]};}
function createFinanceLiveUpdates({db,source,store}){
 db.exec(`CREATE TABLE IF NOT EXISTS finance_report_changes(id INTEGER PRIMARY KEY AUTOINCREMENT,scope TEXT NOT NULL,kind TEXT NOT NULL,month TEXT NOT NULL,before_data TEXT NOT NULL,after_data TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS finance_changes_scope ON finance_report_changes(scope,month,id);
 CREATE TABLE IF NOT EXISTS finance_review_baselines(submission_id TEXT NOT NULL,review_event INTEGER NOT NULL,snapshot TEXT NOT NULL,source_revisions TEXT NOT NULL,change_id INTEGER NOT NULL,PRIMARY KEY(submission_id,review_event));`);
 if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='has_reports'").get())db.exec(`
 CREATE TRIGGER IF NOT EXISTS finance_track_report_insert BEFORE INSERT ON has_reports
 WHEN NEW.kind IN ('da','wwh','rechargeable') AND EXISTS(SELECT 1 FROM finance_submissions WHERE station=json_extract(NEW.scope,'$[0]') AND account=json_extract(NEW.scope,'$[1]') AND (month=NEW.month OR NEW.kind='wwh' AND month>NEW.month))
 BEGIN INSERT INTO finance_report_changes(scope,kind,month,before_data,after_data,actor,at) SELECT NEW.scope,NEW.kind,NEW.month,COALESCE((SELECT data FROM has_reports WHERE scope=NEW.scope AND kind=NEW.kind AND month=NEW.month),'{}'),NEW.data,COALESCE(json_extract(NEW.data,'$.updatedBy'),'Not recorded'),COALESCE(json_extract(NEW.data,'$.updatedAt'),strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE COALESCE((SELECT data FROM has_reports WHERE scope=NEW.scope AND kind=NEW.kind AND month=NEW.month),'{}')<>NEW.data; END;
 CREATE TRIGGER IF NOT EXISTS finance_track_report_update BEFORE UPDATE OF data ON has_reports
 WHEN NEW.kind IN ('da','wwh','rechargeable') AND OLD.data<>NEW.data AND EXISTS(SELECT 1 FROM finance_submissions WHERE station=json_extract(NEW.scope,'$[0]') AND account=json_extract(NEW.scope,'$[1]') AND (month=NEW.month OR NEW.kind='wwh' AND month>NEW.month))
 BEGIN INSERT INTO finance_report_changes(scope,kind,month,before_data,after_data,actor,at) VALUES(NEW.scope,NEW.kind,NEW.month,OLD.data,NEW.data,COALESCE(json_extract(NEW.data,'$.updatedBy'),'Not recorded'),COALESCE(json_extract(NEW.data,'$.updatedAt'),strftime('%Y-%m-%dT%H:%M:%fZ','now'))); END;`);
 const cache=new Map();
 async function capture(row,exportFile=false){
  const scope={station:row.station,account:row.account},revisions=source.revisions(scope,row.month),throughDay=row.kind==='rechargeable'?undefined:JSON.parse(row.snapshot).reportingPeriod?.to,key=JSON.stringify([scope,row.kind,row.month,revisions,exportFile,throughDay]);
  if(!cache.has(key)){
   const pending=source.capture(scope,row.kind,row.month,{exportFile,allowEmpty:true,throughDay});cache.set(key,pending);while(cache.size>(exportFile?4:8))cache.delete(cache.keys().next().value);
   pending.catch(()=>{if(cache.get(key)===pending)cache.delete(key)});
  }
  const result=await cache.get(key);if(!same(revisions,source.revisions(scope,row.month)))fail('The report changed while loading. Refresh and try again.',409);
  // A missing source is not a blank current report: retain the archived submission.
  return result?{...result,snapshot:{...result.snapshot,reportingPeriod:JSON.parse(row.snapshot).reportingPeriod}}:null;
 }
 function activeReview(row){return db.prepare('SELECT id,status,at FROM finance_review_events WHERE submission_id=? ORDER BY id DESC LIMIT 1').get(row.id);}
 function changeToken(stations,accounts){
  const filter=accounts?accounts.length?' AND ('+accounts.map(()=>'(s.station=? AND s.account=?)').join(' OR ')+')':' AND 0':stations===null?'':stations?.length?' AND s.station IN ('+stations.map(()=>'?').join(',')+')':' AND 0';
  const args=accounts?accounts.flatMap(s=>[s.station,s.account]):stations||[];
  const changes=db.prepare('SELECT COALESCE(MAX(c.id),0) AS n FROM finance_report_changes c JOIN finance_submissions s ON c.scope=json_array(s.station,s.account) AND (c.month=s.month OR c.kind=\'wwh\' AND c.month<s.month) WHERE 1=1'+filter).get(...args).n;
  const reviews=db.prepare('SELECT COALESCE(MAX(e.id),0) AS n FROM finance_review_events e JOIN finance_submissions s ON s.id=e.submission_id WHERE 1=1'+filter).get(...args).n;
  const withdrawn=db.prepare('SELECT COALESCE(MAX(w.id),0) AS n FROM finance_submission_withdrawals w JOIN finance_submissions s ON s.id=w.submission_id WHERE 1=1'+filter).get(...args).n;return changes+':'+reviews+':'+withdrawn;
 }
 function baseline(row,event){return db.prepare('SELECT * FROM finance_review_baselines WHERE submission_id=? AND review_event=?').get(row.id,event.id);}
 function changes(row,current){const event=activeReview(row);if(event?.status!=='reviewed')return null;const saved=baseline(row,event),original=cumulative(JSON.parse(saved?.snapshot||row.snapshot),current.financeThroughDay),net=difference(visible(original),visible(current));
  const scope=JSON.stringify([row.station,row.account]),events=db.prepare('SELECT * FROM finance_report_changes WHERE scope=? AND (month=? OR kind=\'wwh\' AND month<?) AND id>? ORDER BY id').all(scope,row.month,row.month,saved?.change_id||0).filter(e=>saved||e.at>event.at).map(e=>({id:e.id,kind:e.kind,month:e.month,at:e.at,actor:e.actor,changes:difference(inputs(inputWithinPeriod({...JSON.parse(e.before_data),_periods:current.financePeriods},e.kind,current.financeThroughDay,current.financeDaDays)),inputs(inputWithinPeriod({...JSON.parse(e.after_data),_periods:current.financePeriods},e.kind,current.financeThroughDay,current.financeDaDays)))})).filter(e=>e.changes.length);
  return {reviewedAt:event.at,baselineSource:saved?'reviewed':'submitted',changed:net.length>0||events.length>0,net,events};
 }
 async function view(row){const current=await capture(row);return {snapshot:current?.snapshot||JSON.parse(row.snapshot),sourceRevisions:current?.sourceRevisions||null,live:Boolean(current),updatedAt:current?.updatedAt||null,updatedBy:current?.updatedBy||null,changesAfterReview:changes(row,current?.snapshot||JSON.parse(row.snapshot))};}
 async function file(row,file){if(file.category!=='generated')return file;const current=await capture(row,true);if(!current?.file)return file;let content=Buffer.from(current.file);const audit=changes(row,current.snapshot);
  if(audit?.changed){
   const Excel=require('exceljs'),book=new Excel.Workbook();await book.xlsx.load(content);const report=book.worksheets[0];
   if(row.kind!=='rechargeable')for(const change of audit.net){const address=/^cells\.([A-Z]+\d+)$/.exec(change.field)?.[1];if(address)report.getCell(address).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFF0BC'}};}
   const sheet=book.addWorksheet('Changes after review');sheet.columns=[{header:'Location / field',key:'field',width:42},{header:'Before',key:'before',width:40},{header:'After',key:'after',width:40},{header:'Changed by',key:'actor',width:25},{header:'Changed at',key:'at',width:28}];sheet.views=[{state:'frozen',ySplit:1}];
   const text=value=>value===null||value===undefined?'(empty)':typeof value==='object'?JSON.stringify(value):String(value);
   sheet.addRow({field:'Finance review recorded',at:audit.reviewedAt});sheet.addRow({field:'Current changes compared with reviewed copy'});
   for(const change of audit.net)sheet.addRow({field:change.field,before:text(change.before),after:text(change.after)});
   sheet.addRow({field:'Saved edit history after review'});
   for(const event of audit.events)for(const change of event.changes)sheet.addRow({field:event.kind.toUpperCase()+' '+event.month+' · '+change.field,before:text(change.before),after:text(change.after),actor:event.actor,at:event.at});
   if(!audit.events.length)sheet.addRow({field:'Edits predate detailed tracking; exact authors and edit times were not recorded.'});
   sheet.getRow(1).font={bold:true};for(const r of sheet.getRows(1,sheet.rowCount)||[])r.alignment={vertical:'top',wrapText:true};
   content=Buffer.from(await book.xlsx.writeBuffer());
  }
  if(!same(current.sourceRevisions,source.revisions({station:row.station,account:row.account},row.month)))fail('The report changed while preparing the download. Please retry.',409);
  return {...file,content,bytes:content.length,sha256:createHash('sha256').update(content).digest('hex')};}
 async function review(row,reviewed,user,expectedEvent,expectedRevisions,authorize=()=>{}){const current=reviewed?await capture(row):null;if(reviewed&&expectedRevisions&&!same(expectedRevisions,current?.sourceRevisions))fail('The report changed since you opened it. Refresh and review the latest changes.',409);
  return db.transaction(()=>{
   authorize();
   if(current&&!same(current.sourceRevisions,source.revisions({station:row.station,account:row.account},row.month)))fail('The report changed before review. Refresh and try again.',409);
   const result=store.review(row.id,reviewed?'reviewed':'pending','',user,expectedEvent);
   if(reviewed){const event=activeReview(row),scope=JSON.stringify([row.station,row.account]),mark=db.prepare('SELECT COALESCE(MAX(id),0) AS id FROM finance_report_changes WHERE scope=? AND (month=? OR kind=\'wwh\' AND month<?)').get(scope,row.month,row.month).id;
    db.prepare('INSERT INTO finance_review_baselines VALUES(?,?,?,?,?)').run(row.id,event.id,JSON.stringify(current?.snapshot||JSON.parse(row.snapshot)),JSON.stringify(current?.sourceRevisions||{}),mark);}
   return result;
  })();
 }
 return {view,file,review,changeToken};
}
module.exports={createFinanceLiveUpdates,difference,visible,inputs};
