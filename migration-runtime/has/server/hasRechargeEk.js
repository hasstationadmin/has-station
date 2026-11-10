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
async function workbook(month,scope,entries,dayFlights,labels,scheduledTimes,dayScheduledTimes,summaryFormats){
 const Excel=require('exceljs'),book=new Excel.Workbook(),summary=book.addWorksheet('Summary');
 const {year,month:m,name}=require('./hasReportCalendar').reportMonth(month),last=new Date(Date.UTC(year,m,0)).getUTCDate(),daily=totals(entries),byDay=new Map();
 labels=labels?.length===6?labels:roles;
 summary.mergeCells('A1:AD1');summary.getCell('A1').value='HALLMARK AVIATION SERVICES';summary.mergeCells('A2:AD2');summary.getCell('A2').value='MONTHLY CHARGE SUMMARY REPORT';summary.getCell('A4').value='ACCOUNT';summary.mergeCells('B4:K4');summary.getCell('B4').value='EMIRATES - '+scope.station;summary.getCell('A6').value='MONTH';summary.mergeCells('B6:K6');summary.getCell('B6').value=name.toUpperCase()+' / '+year;
 summary.getColumn(1).width=12;summary.getCell('A9').value='DATE';
 for(let g=0;g<6;g++){const start=2+g*5;summary.mergeCells(8,start,8,start+3);summary.getCell(8,start).value=labels[g].toUpperCase();for(let c=0;c<4;c++){summary.getColumn(start+c).width=12;summary.getCell(9,start+c).value=['Straight Time','Overtime','Double Time','Training Hours'][c];}if(g<5)summary.getColumn(start+4).width=3;}
 for(let d=1;d<=31;d++){summary.getCell(d+9,1).value=d;summary.getRow(d+9).hidden=d>last;}
 summary.getCell('A42').value='TTL HRS';summary.mergeCells('A45:F45');summary.getCell('A45').value='HAS BUSINESS MNGR - NAME:';summary.mergeCells('H45:O45');summary.getCell('H45').value='SIGNATURE:';
 for(let day=1;day<=last;day++){
  const found=entries.filter(e=>e.day===day),list=found.length?found:[{day,lines:[],fields:{}}];
  for(let i=0;i<list.length;i++){
   const e=list[i],sheet=book.addWorksheet(String(day)+(i?'-'+(i+1):''));byDay.set(day,[...(byDay.get(day)||[]),sheet.name]);
   sheet.mergeCells('A1:Z1');sheet.getCell('A1').value='HALLMARK AVIATION SERVICES';sheet.mergeCells('A2:Z2');sheet.getCell('A2').value='EK DAILY LOG - RECHARGEABLE HOURS';sheet.getCell('A4').value='ACCOUNT';sheet.mergeCells('B4:H4');sheet.getCell('B4').value=scope.station+'/EK';sheet.getCell('K4').value='DATE';sheet.mergeCells('L4:Q4');sheet.getCell('L4').value=month+'-'+String(day).padStart(2,'0');
   const fields={...scheduledTimes,...e.fields,...dayScheduledTimes?.[day]};
   for(let leg=0;leg<4;leg++){
    const top=6+leg*2,source=leg<2?9:12,right=leg%2===1;
    const addresses=right?['M'+source,'P'+source,'S'+source,'M'+(source+1),'P'+(source+1),'S'+(source+1)]:['B'+source,'F'+source,'I'+source,'B'+(source+1),'F'+(source+1),'I'+(source+1)];
    ['Flight','STA','STD','Delay code','ATA','ATD'].forEach((label,j)=>{const c=1+j*4;sheet.getCell(top,c).value=label;sheet.mergeCells(top+1,c,top+1,c+3);sheet.getCell(top+1,c).value=fields[addresses[j]]||(j===0?(e.flight||dayFlights?.[day]||''):'');});
   }
   sheet.mergeCells('A15:Z15');sheet.getCell('A15').value='Reason for Delay / Recharge';sheet.mergeCells('A16:Z19');sheet.getCell('A16').value=[e.reason,...['A17','A18','A19'].map(a=>fields[a])].filter(Boolean).join('\n');
   sheet.getCell('A21').value='NAME';sheet.getCell('Z21').value='REMARKS';for(let g=0;g<6;g++){sheet.mergeCells(21,2+g*4,21,5+g*4);sheet.getCell(21,2+g*4).value=labels[g];for(let c=0;c<4;c++)sheet.getCell(22,2+g*4+c).value=categories[c];}
   for(const row of e.rows||[]){sheet.getCell(row.row,1).value=row.name;sheet.getCell(row.row,26).value=row.reason;}
   for(const l of e.lines){const r=l.row;sheet.getCell(r,1).value=l.name;sheet.getCell(r,2+roles.indexOf(role(l.role))*4+categories.indexOf(l.category)).value=l.hours;sheet.getCell(r,26).value=l.reason||e.rows?.find(x=>x.row===r)?.reason||'';}
   sheet.getCell('A60').value='TOTAL';for(let c=2;c<=25;c++)sheet.getCell(60,c).value={formula:`SUM(${col(c)}23:${col(c)}59)`,result:e.lines.filter(l=>2+roles.indexOf(role(l.role))*4+categories.indexOf(l.category)===c).reduce((n,l)=>n+l.hours,0)};
   sheet.mergeCells('A64:H64');sheet.getCell('A64').value='HAS BUSINESS MANAGER';sheet.mergeCells('J64:R64');sheet.getCell('J64').value='SIGNATURE';sheet.mergeCells('T64:Z64');sheet.getCell('T64').value='DATE';
   sheet.getColumn(1).width=22;sheet.getColumn(26).width=30;for(let c=2;c<=25;c++)sheet.getColumn(c).width=8;
   style(sheet,26,64);for(let r=23;r<=60;r++)for(let c=2;c<=25;c++)sheet.getCell(r,c).numFmt='0.00';require('./hasReportFormatting').apply(sheet,e.formats||{});sheet.pageSetup.printArea='A1:Z64';if(e.lines.length)sheet.properties.tabColor={argb:'FF00B050'};
  }
 }
 for(let d=1;d<=last;d++)for(let g=0;g<6;g++)for(let c=0;c<4;c++)summary.getCell(d+9,2+g*5+c).value={formula:'SUM('+byDay.get(d).map(s=>"'"+s+"'!"+col(2+g*4+c)+'60').join(',')+')',result:daily[d]?.[g*4+c]||0};
 for(let g=0;g<6;g++)for(let c=0;c<4;c++){const n=2+g*5+c;summary.getCell(42,n).value={formula:`SUM(${col(n)}10:${col(n)}40)`,result:Object.values(daily).reduce((s,a)=>s+a[g*4+c],0)};for(let r=10;r<=42;r++)summary.getCell(r,n).numFmt='0.00';}
 style(summary,30,45);summary.getRow(9).height=32;summary.pageSetup.printArea='A1:AD47';require('./hasReportFormatting').apply(summary,Object.fromEntries(Object.entries(summaryFormats||{}).filter(([a])=>headingAddresses.includes(a)).map(([a,f])=>[a.replace(/1$/,'8'),f])));book.calcProperties.fullCalcOnLoad=true;return book;
}
function style(sheet,columns,rows){
 sheet.pageSetup={orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:1,margins:{left:.2,right:.2,top:.3,bottom:.3,header:0,footer:0}};
 for(let r=1;r<=rows;r++){sheet.getRow(r).height=20;for(let c=1;c<=columns;c++){const cell=sheet.getCell(r,c);cell.font={name:'Arial',size:10,bold:[1,2,8,9,21,22,42,60].includes(r)};cell.alignment={horizontal:'center',vertical:'middle',wrapText:true};if(r>=8&&r<=42||r>=21&&r<=60)cell.border={top:{style:'thin'},bottom:{style:'thin'},left:{style:'thin'},right:{style:'thin'}};}}
}
module.exports={roles,isEK,normalize,totals,col,headingAddresses,workbook};
