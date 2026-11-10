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
async function workbook(month,scope,entries,dayFlights,labels,scheduledTimes,dayScheduledTimes,summaryFormats){
 const Excel=require('exceljs');
 const book=new Excel.Workbook();
 await book.xlsx.readFile(require('node:path').join(__dirname,'../resources/has-report-templates/rechargeable-ek-summary.xlsx'));
 const summary=book.getWorksheet('Summary');
 const {year,month:m,name}=require('./hasReportCalendar').reportMonth(month);
 const last=new Date(Date.UTC(year,m,0)).getUTCDate(),daily=totals(entries);
 const headings=labels?.length===roles.length?labels:roles;
 summary.getCell('B4').value='EMIRATES - '+scope.station;
 summary.getCell('B6').value=name.toUpperCase()+' / '+year;
 for(let day=1;day<=31;day++)summary.getRow(day+9).hidden=day>last;
 for(const [group,start] of summaryStarts.entries()){
  summary.getCell(8,start).value=headings[group].toUpperCase();
  for(let category=0;category<categories.length;category++){
   const column=start+category, index=group*4+category;
   let total=0;
   for(let day=1;day<=last;day++){
    const hours=daily[day]?.[index]||0;
    summary.getCell(day+9,column).value=hours;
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
