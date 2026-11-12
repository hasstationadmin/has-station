const airline=require('./hasRechargeAirline');
const recharge=require('./hasRecharge'),ek=require('./hasRechargeEk'),sq=require('./hasRechargeSq'),{calculate}=require('../public/has-report-math'),{exportWorkbook}=require('./hasReportLayout');
function createFinanceSource({database,read,template,scopedTemplate,exportTemplate=scopedTemplate,apply,linkDA}){
 const revisions=(scope,month)=>{const result=Object.fromEntries(['wwh','da','rechargeable'].map(kind=>[kind,read(scope,kind,month).revision]));for(let yearMonth=month;yearMonth>'2026-01';){const d=new Date(yearMonth+'-15T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);yearMonth=d.toISOString().slice(0,7);result['wwh:'+yearMonth]=read(scope,'wwh',yearMonth).revision}return result;};
 async function capture(scope,kind,month,{exportFile=false,allowEmpty=false,throughDay}={}){
  const sourceRevisions=revisions(scope,month),raw=read(scope,kind,month);if(!raw.revision&&!allowEmpty)return null;
  let saved=kind==='rechargeable'?airline.config(scope)?airline.normalize(raw,scope):sq.isSQ(scope)?sq.normalize(raw):ek.isEK(scope)?ek.normalize(raw):raw:raw;
  let snapshot,file;
  if(kind==='rechargeable'){
   const roles=airline.config(scope)?.roles||(sq.isSQ(scope)?sq.roles:ek.isEK(scope)?ek.roles:['Agent','Supervisor','Duty Manager']);
   const roleLabels=sq.isSQ(scope)?sq.labels:saved.roleLabels?.length===roles.length?saved.roleLabels:roles;
   snapshot={kind,month,scope,periods:recharge.periods(await template('wwh',month,scope)),entries:(saved.entries||[]).map(e=>recharge.withScheduledTimes(e,recharge.sharedScheduledTimes(saved),saved.dayScheduledTimes||{})),roles,roleLabels,totals:recharge.totals(saved.entries||[],scope),dayFlights:saved.dayFlights||{},scheduledTimes:recharge.sharedScheduledTimes(saved),dayScheduledTimes:saved.dayScheduledTimes||{},summaryFormats:saved.summaryFormats||{}};
   if(exportFile){if(sq.isSQ(scope))file=await sq.exportWorkbook(month,snapshot.entries,snapshot.dayFlights,recharge.detailFields,snapshot.scheduledTimes,snapshot.dayScheduledTimes);else{const book=await recharge.workbook(month,scope,snapshot.entries,snapshot.dayFlights,roleLabels,snapshot.scheduledTimes,snapshot.dayScheduledTimes,snapshot.summaryFormats);file=await exportWorkbook(book,book.worksheets[0].name);}}
  }else{
   const model=await (exportFile?exportTemplate:scopedTemplate)(kind,month,scope,saved.extraRows);apply(model,saved.values,true);const daSource=await linkDA(model,scope);if(throughDay){model.financePeriods=require('./financePeriods').periods(model);if(daSource)model.financeDaDays=daSource.days;else if(kind==='da')model.financeDaDays=model.days;require('./financeCumulative').cumulative(model,throughDay);}const {workbook,...view}=model;
   snapshot={...view,scope,formats:saved.formats||{},calculated:calculate(model.cells)};
   if(exportFile){for(const sheet of [...workbook.worksheets])if(sheet.name!==model.sheetName)workbook.removeWorksheet(sheet.id);const sheet=workbook.getWorksheet(model.sheetName);if(model.financeRows){const visible=new Set(model.financeRows);for(let row=1;row<=model.rows;row++)sheet.getRow(row).hidden=!visible.has(row);}for(const [address,cell] of Object.entries(model.cells)){if(cell.webOnly)continue;sheet.getCell(address).value=cell.sourceFormula?cell.value:cell.formula?{formula:cell.formula,result:snapshot.calculated[address]}:cell.value===''?null:cell.value;}require('./hasReportFormatting').apply(sheet,snapshot.formats);file=await exportWorkbook(workbook,model.sheetName);}
  }
  if(JSON.stringify(sourceRevisions)!==JSON.stringify(revisions(scope,month)))throw Object.assign(Error('The report changed while preparing this version. Please retry.'),{status:409});
  return {revision:saved.revision,sourceRevisions,snapshot,file,updatedBy:saved.updatedBy||'',updatedAt:saved.updatedAt||null};
 }
 return {database,capture,revisions};
}
module.exports={createFinanceSource};
