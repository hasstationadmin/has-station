const PDF_RETENTION_MS=90*24*60*60*1000;
function pdfAvailable(record,now=new Date()){
 const completed=Date.parse(record.completedAt);
 return Number.isFinite(completed)&&now.getTime()<completed+PDF_RETENTION_MS;
}
function pruneExpiredPdfs(db,now){
 let count=0;const clear=db.prepare('UPDATE has_pbb_records SET pdf=NULL WHERE id=?');
 for(const row of db.prepare('SELECT id,data FROM has_pbb_records WHERE pdf IS NOT NULL').all())if(!pdfAvailable(JSON.parse(row.data),now)){clear.run(row.id);count++;}
 return count;
}
module.exports={PDF_RETENTION_MS,pdfAvailable,pruneExpiredPdfs};
