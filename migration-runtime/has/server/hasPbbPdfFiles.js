// Jet Bridge PDFs live as files beside pbb.db instead of inside it, so the database (and every
// backup copy of it) stays small. A file is named after its record and checklist generation
// (resetToken): resetting a checklist makes the old file stale without touching the disk inside
// the reset transaction, and the cleanup timer removes stale and expired files.
// PDFs are rebuilt from the record when missing, so the files are a cache, not the source of truth.
// Older PDFs still stored in the pdf column are read as a fallback until they are moved out.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
function createPbbPdfFiles(db,{dir=null}={}){
 // Prepared on first use: the table is created after this store during service start-up.
 const statements={},sql=(key,text)=>statements[key]||(statements[key]=db.prepare(text));
 const selectBlob={get:id=>sql('select','SELECT pdf FROM has_pbb_records WHERE id=?').get(id)},clearBlob={run:id=>sql('clear','UPDATE has_pbb_records SET pdf=NULL WHERE id=?').run(id)};
 if(!dir){
  // No file location (in-memory databases in tests): keep PDFs in the database as before.
  return {dir:null,get:record=>selectBlob.get(record.id)?.pdf||null,set:(record,pdf)=>sql('set','UPDATE has_pbb_records SET pdf=? WHERE id=?').run(pdf,record.id),clear:record=>clearBlob.run(record.id),prune:()=>0};
 }
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const generation=record=>crypto.createHash('sha256').update(String(record.resetToken||'')).digest('hex').slice(0,16);
 const file=record=>path.join(dir,Buffer.from(String(record.id)).toString('base64url')+'.'+generation(record)+'.pdf');
 function get(record){
  try{return fs.readFileSync(file(record));}catch(error){if(error.code!=='ENOENT')throw error;}
  return selectBlob.get(record.id)?.pdf||null;
 }
 function set(record,pdf){
  const target=file(record),temporary=target+'.'+process.pid+'.'+crypto.randomBytes(4).toString('hex')+'.tmp';
  fs.writeFileSync(temporary,pdf,{mode:0o600});fs.renameSync(temporary,target);
  clearBlob.run(record.id);
 }
 function clear(record){fs.rmSync(file(record),{force:true});clearBlob.run(record.id);}
 // Removes files whose record is gone, was reset, or is past PDF retention; returns how many.
 function prune(keep){
  let count=0,names;try{names=fs.readdirSync(dir);}catch{return 0;}
  const find=sql('find','SELECT data FROM has_pbb_records WHERE id=?'),now=Date.now();
  for(const name of names){
   const full=path.join(dir,name);
   if(name.endsWith('.tmp')){try{if(now-fs.statSync(full).mtimeMs>3600000){fs.rmSync(full,{force:true});}}catch{}continue;}
   const match=/^([A-Za-z0-9_-]+)\.([0-9a-f]{16})\.pdf$/.exec(name);if(!match)continue;
   const row=find.get(Buffer.from(match[1],'base64url').toString());let record=null;try{record=row&&JSON.parse(row.data);}catch{}
   if(!record||generation(record)!==match[2]||!keep(record)){fs.rmSync(full,{force:true});count++;}
  }
  return count;
 }
 return {dir,get,set,clear,prune};
}
module.exports={createPbbPdfFiles};
