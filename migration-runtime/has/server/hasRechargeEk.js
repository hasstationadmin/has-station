const roles=['Manager','Supervisor','Load Control','Ticketing Agent','Lounge','CSA'];
const categories=['ST','T5','DT','TRAIN'];
const isEK=scope=>String(scope?.account||'').toUpperCase()==='EK';
const role=value=>value==='Agent'?'CSA':value==='Duty Manager'?'Manager':value;
function normalize(saved){
 const migrated=saved.ekFormatVersion===1;
 const entries=(saved.entries||[]).map(e=>({...e,lines:(e.lines||[]).map(l=>({...l,role:role(l.role)})),formats:migrated?e.formats||{}:Object.fromEntries(Object.entries(e.formats||{}).map(([a,f])=>{const match=/^([B-N])(2[3-9]|[3-5][0-9])$/.exec(a);if(!match)return [a,f];const index=match[1].charCodeAt(0)-66;return [(index===12?'Z':col(2+[5,1,0][Math.floor(index/4)]*4+index%4))+match[2],f];}))}));
 const roleLabels=saved.roleLabels?.length===6?saved.roleLabels:roles;
 return {...saved,entries,roleLabels,ekFormatVersion:1,summaryFormats:migrated?saved.summaryFormats||{}:Object.fromEntries(Object.entries(saved.summaryFormats||{}).filter(([a])=>['C1','G1','K1'].includes(a)).map(([a,f])=>[{C1:'AA1',G1:'G1',K1:'B1'}[a],f]))};
}
function totals(entries){const result={};for(const e of entries){result[e.day]??=Array(24).fill(0);for(const l of e.lines){const index=roles.indexOf(role(l.role))*4+categories.indexOf(l.category);if(index>=0)result[e.day][index]+=l.hours;}}return result;}
const col=n=>{let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;};
const headingAddresses=roles.map((_,i)=>col(2+i*5)+'1');
const summaryStarts=[2,7,12,17,22,32];
const dailyStarts=[2,7,12,17,22,27];
const dailyHeadings=['C16','H16','M16','Q16','W16','AB16'];
const flightFields=[
 ['B9','F9','I9','B10','F10','I10'],
 ['M9','P9','S9','M10','P10','S10'],
 ['B12','F12','I12','B13','F13','I13'],
 ['M12','P12','S12','M13','P13','S13']
];
const templateFlights=[
 ['B6','H6','M6','B7','H7','M7'],
 ['B9','H9','M9','B10','H10','M10']
];
const dailyColumn=index=>dailyStarts[Math.floor(index/4)]+index%4;

function fillDay(sheet,date,scope,entry,headings,flight,scheduledTimes,dayScheduledTimes,continued){
 const {withScheduledTimes,rowRemark}=require('./hasRecharge');
 const fields=withScheduledTimes(entry,scheduledTimes,dayScheduledTimes).fields;
 const addresses={F7:'H4',A16:'B12'};
 sheet.getCell('B4').value=scope.account;
 sheet.getCell('C4').value=scope.station;
 sheet.getCell('H4').value=date;
 for(const [index,source] of flightFields.slice(0,2).entries()){
  source.forEach((address,i)=>{
   const target=templateFlights[index][i];
   addresses[address]=target;
   sheet.getCell(target).value=fields[address]||(index===0&&i===0?entry.flight||flight:null);
  });
 }
 const extraFlights=flightFields.slice(2).map((source,index)=>{
  const details=source.flatMap((address,i)=>fields[address]?[['Flight','STA','STD','Delay code','ATA','ATD'][i]+' '+fields[address]]:[]);
  return details.length?'Flight '+(index+3)+': '+details.join(' / '):'';
 });
 sheet.getCell('B12').value=[entry.reason,fields.A17,fields.A18,fields.A19,...extraFlights].filter(Boolean).join('\n')||null;
 dailyHeadings.forEach((address,index)=>{sheet.getCell(address).value=headings[index].toUpperCase();});

 const rowNumber=row=>continued?18:row-5;
 const inPage=row=>continued?row===59:row<59;
 const hours=Array(24).fill(0);
 for(const row of entry.rows||[]){
  if(!inPage(row.row))continue;
  sheet.getCell(rowNumber(row.row),1).value=row.name;
  sheet.getCell(rowNumber(row.row),32).value=rowRemark(entry,row.reason);
 }
 for(const [index,line] of (entry.lines||[]).entries()){
  const source=line.row||23+index;
  if(!inPage(source))continue;
  const row=rowNumber(source);
  const category=roles.indexOf(role(line.role))*4+categories.indexOf(line.category);
  sheet.getCell(row,1).value=line.name;
  sheet.getCell(row,dailyColumn(category)).value=line.hours;
  if(line.reason)sheet.getCell(row,32).value=rowRemark(entry,line.reason);
  hours[category]+=line.hours;
 }
 for(const [index,result] of hours.entries()){
  const column=dailyColumn(index),letter=col(column);
  sheet.getCell(55,column).value={formula:`SUM(${letter}18:${letter}53)`,result};
 }
 const formats={};
 for(const [address,format] of Object.entries(entry.formats||{})){
  const match=/^([A-Z]+)(2[3-9]|[3-5][0-9])$/.exec(address);
  if(match&&inPage(+match[2])){
   const index=match[1].charCodeAt(0)-66;
   const column=match[1]==='A'?'A':match[1]==='Z'?'AF':col(dailyColumn(index));
   formats[column+rowNumber(+match[2])]=format;
  }else if(addresses[address])formats[addresses[address]]=format;
 }
 require('./hasReportFormatting').apply(sheet,formats);
}
async function workbook(month,scope,entries,dayFlights,labels,scheduledTimes,dayScheduledTimes,summaryFormats){
 const Excel=require('exceljs');
 const book=new Excel.Workbook();
 await book.xlsx.readFile(require('node:path').join(__dirname,'../resources/has-report-templates/rechargeable-ek-summary.xlsx'));
 const summary=book.getWorksheet('Summary');
 const {year,month:m,name}=require('./hasReportCalendar').reportMonth(month);
 const last=new Date(Date.UTC(year,m,0)).getUTCDate(),daily=totals(entries);
 const headings=labels?.length===roles.length?labels:roles;
 const {summaryFlight}=require('./hasRecharge');
 const sheetsByDay=new Map();
 for(let day=1;day<=31;day++){
  const sheet=book.getWorksheet(String(day));
  if(day>last){book.removeWorksheet(sheet.id);continue;}
  const charges=entries.filter(entry=>entry.day===day);
  if(!charges.length)charges.push({day});
  const pages=charges.flatMap(entry=>[false,...((entry.lines||[]).some(line=>line.row===59)||(entry.rows||[]).some(row=>row.row===59)?[true]:[])].map(continued=>({entry,continued})));
  const model=sheet.model;
  const sheets=pages.map(({entry,continued},index)=>{
   const name=String(day)+(index?'-'+(index+1):'');
   const target=index?book.addWorksheet(name):sheet;
   if(index)target.model={...structuredClone(model),id:target.id,name,mergeCells:model.merges};
   return {target,entry,continued};
  });
  const date=new Date(Date.UTC(year,m-1,day)),flight=summaryFlight(entries,dayFlights||{},day);
  for(const {target,entry,continued} of sheets)fillDay(target,date,scope,entry,headings,flight,scheduledTimes,dayScheduledTimes,continued);
  sheetsByDay.set(day,sheets.map(({target})=>target.name));
 }
 summary.getCell('B4').value='EMIRATES - '+scope.station;
 summary.getCell('B6').value=name.toUpperCase()+' / '+year;
 for(let day=1;day<=31;day++){
  summary.getRow(day+9).hidden=day>last;
  if(day>last)for(const start of summaryStarts)for(let category=0;category<4;category++)summary.getCell(day+9,start+category).value=null;
 }
 for(const [group,start] of summaryStarts.entries()){
  summary.getCell(8,start).value=headings[group].toUpperCase();
  for(let category=0;category<categories.length;category++){
   const column=start+category, index=group*4+category;
   let total=0;
   for(let day=1;day<=last;day++){
    const hours=daily[day]?.[index]||0;
    const letter=col(dailyColumn(index));
    const references=sheetsByDay.get(day).map(sheet=>`'${sheet}'!${letter}55`);
    summary.getCell(day+9,column).value={formula:`SUM(${references.join(',')})`,result:hours};
    total+=hours;
   }
   summary.getCell(42,column).value={formula:`SUM(${col(column)}10:${col(column)}40)`,result:total};
  }
 }
 const formats=Object.fromEntries(headingAddresses.flatMap((address,index)=>summaryFormats?.[address]?[[col(summaryStarts[index])+'8',summaryFormats[address]]]:[]));
 require('./hasReportFormatting').apply(summary,formats);
 book.calcProperties.fullCalcOnLoad=true;
 return book;
}
module.exports={roles,isEK,normalize,totals,col,headingAddresses,workbook};
