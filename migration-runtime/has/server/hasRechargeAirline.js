const path=require('node:path');
const {col}=require('./hasRechargeEk');
const categories=['ST','T5','DT','TRAIN'];
const specs={
 VS:{file:'vs',roles:['Manager','Supervisor','TCO Agent','Ticketing Agent','Baggage Agent','FMU Agent','Clubhouse Agent','CSA'],start:21,end:73,total:75,heading:19,footer:80,remark:41,legacy:[7,1,0]},
 LHG:{file:'lhg',roles:['PAX','PA','Service Desk','TRC','LH Lounge','Supervisor','Duty Manager'],start:24,end:64,total:66,heading:22,footer:71,remark:37,legacy:[0,5,6]}
};
function config(scope){return scope?.station==='LAX'?(scope.account==='VS'?specs.VS:['LX','LH','OS'].includes(scope.account)?specs.LHG:null):null;}
function normalize(saved,scope){
 const spec=config(scope);if(!spec)return saved;const migrated=saved.airlineFormatVersion===1;
 const mapRole=r=>r==='Agent'?spec.roles[spec.legacy[0]]:r==='Supervisor'?spec.roles[spec.legacy[1]]:r==='Duty Manager'?spec.roles[spec.legacy[2]]:r;
 const formats=f=>migrated?f||{}:Object.fromEntries(Object.entries(f||{}).map(([a,v])=>{const m=/^([B-N])(2[3-9]|[3-5][0-9])$/.exec(a);if(!m)return [a,v];const i=m[1].charCodeAt(0)-66;return [col(i===12?spec.roles.length*4+2:2+spec.legacy[Math.floor(i/4)]*4+i%4)+m[2],v];}));
 return {...saved,airlineFormatVersion:1,entries:(saved.entries||[]).map(e=>({...e,lines:(e.lines||[]).map(l=>({...l,role:mapRole(l.role)})),formats:formats(e.formats)})),roleLabels:saved.roleLabels?.length===spec.roles.length?saved.roleLabels:spec.roles,summaryFormats:migrated?saved.summaryFormats||{}:Object.fromEntries(Object.entries(saved.summaryFormats||{}).filter(([a])=>['C1','G1','K1'].includes(a)).map(([a,f])=>[col(2+spec.legacy[['C1','G1','K1'].indexOf(a)]*5)+'1',f]))};
}
function totals(entries,scope){const spec=config(scope),days={};for(const e of entries){days[e.day]??=Array(spec.roles.length*4).fill(0);for(const l of e.lines||[]){const i=spec.roles.indexOf(l.role)*4+categories.indexOf(l.category);if(i>=0)days[e.day][i]+=l.hours;}}return days;}
const num=a=>[...a].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
async function workbook(month,scope,entries,flights={},labels,scheduled={},dayTimes={},summaryFormats={}){
 const Excel=require('exceljs'),spec=config(scope),book=new Excel.Workbook();
 await book.xlsx.readFile(path.join(__dirname,'../resources/has-report-templates/rechargeable-'+spec.file+'-2026.xlsx'));
 const normalized=normalize({entries,roleLabels:labels,airlineFormatVersion:entries.some(e=>(e.lines||[]).some(l=>l.role==='Agent'))?undefined:1},scope);entries=normalized.entries;labels=normalized.roleLabels;
 const {year,month:m,name}=require('./hasReportCalendar').reportMonth(month),last=new Date(Date.UTC(year,m,0)).getUTCDate(),summary=book.getWorksheet('Summary'),sample=structuredClone(book.getWorksheet('1').model),references=book.getWorksheet('Contracted Hrs')?.model;
 for(const sheet of [...book.worksheets])if(sheet!==summary)book.removeWorksheet(sheet.id);
 const daily=totals(entries,scope),byDay=new Map(),starts=spec.roles.map((_,i)=>2+i*5),heading=labels?.length===spec.roles.length?labels:spec.roles;
 const targetColumn=i=>starts[Math.floor(i/4)]+i%4;
 for(let day=1;day<=last;day++){
  const charges=entries.filter(e=>e.day===day);if(!charges.length)charges.push({day,lines:[]});const names=[];
  charges.forEach((entry,index)=>{
   const title=String(day)+(index?'-'+(index+1):''),sheet=book.addWorksheet(title);sheet.model={...structuredClone(sample),id:sheet.id,name:title,mergeCells:sample.merges};sheet.name=title;names.push(title);
   // Remove reference staff and dates from the supplied sample; production entries supply identity.
   for(let r=spec.start;r<=spec.end;r++)for(let c=1;c<=spec.remark;c++)sheet.getCell(r,c).value=null;
   sheet.getCell('B4').value=scope.account;sheet.getCell('C4').value=scope.station;sheet.getCell('H4').value=new Date(Date.UTC(year,m-1,day));sheet.getCell('H4').numFmt='mm/dd/yyyy';
   const fields=require('./hasRecharge').withScheduledTimes(entry,scheduled,dayTimes).fields;
   const addressMap={F7:'H4',A16:spec.file==='vs'?'B17':'B19'};
   for(let leg=0;leg<4;leg++){
    const sourceRow=leg<2?9:12,right=leg%2===1,sourceColumns=right?['M','P','S']:['B','F','I'],row=6+leg*3;
    sourceColumns.forEach((column,i)=>{for(let offset=0;offset<2;offset++){const a=column+(sourceRow+offset),target=['B','H','M'][i]+(row+offset);addressMap[a]=target;sheet.getCell(target).value=fields[a]||(leg===0&&i===0&&!offset?entry.flight||require('./hasRecharge').summaryFlight(entries,flights,day):null);}});
   }
   sheet.mergeCells(spec.file==='vs'?'B17:N18':'B19:N21');sheet.getCell(addressMap.A16).alignment={vertical:'top',wrapText:true};
   sheet.getCell(addressMap.A16).value=[entry.reason,fields.A17,fields.A18,fields.A19].filter(Boolean).join('\n')||null;
   if(spec.file==='vs'){sheet.getCell('A17').value='Reason / Recharge';sheet.getCell(20,spec.remark).value='Comment';sheet.getColumn(spec.remark).width=30;for(let r=20;r<=spec.end;r++){const c=sheet.getCell(r,spec.remark);c.style={...sheet.getCell(r,1).style,alignment:{vertical:'middle',wrapText:true,horizontal:'left'}};}}
   starts.forEach((c,i)=>{const a=spec.file==='lhg'&&i>=2?col(c+1)+spec.heading:col(c)+spec.heading;sheet.getCell(a).value=heading[i];});
   const rowOf=r=>spec.start+r-23,hours=Array(spec.roles.length*4).fill(0);
   for(const row of entry.rows||[]){sheet.getCell(rowOf(row.row),1).value=row.name;sheet.getCell(rowOf(row.row),spec.remark).value=require('./hasRecharge').rowRemark(entry,row.reason);}
   for(const [i,line] of (entry.lines||[]).entries()){
    const role=spec.roles.indexOf(line.role),cat=categories.indexOf(line.category);if(role<0||cat<0)throw Error('Unknown saved Recharge role; review before export.');const r=rowOf(line.row||23+i),j=role*4+cat;
    sheet.getCell(r,1).value=line.name;sheet.getCell(r,targetColumn(j)).value=line.hours;hours[j]+=line.hours;if(line.reason)sheet.getCell(r,spec.remark).value=require('./hasRecharge').rowRemark(entry,line.reason);
   }
   hours.forEach((result,i)=>{const c=targetColumn(i);sheet.getCell(spec.total,c).value={formula:`SUM(${col(c)}${spec.start}:${col(c)}${spec.end})`,result};});
   const formats={};for(const [a,f] of Object.entries(entry.formats||{})){const match=/^([A-Z]+)(2[3-9]|[3-5][0-9])$/.exec(a);if(match){const c=num(match[1]),target=c===1?1:c===spec.roles.length*4+2?spec.remark:targetColumn(c-2);formats[col(target)+rowOf(+match[2])]=f;}else if(addressMap[a])formats[addressMap[a]]=f;}
   require('./hasReportFormatting').apply(sheet,formats);sheet.pageSetup={...sheet.pageSetup,orientation:'landscape',paperSize:5,fitToPage:true,fitToWidth:1,fitToHeight:1,printArea:'A1:'+col(Math.max(40,spec.remark))+spec.footer};
  });byDay.set(day,names);
 }
 summary.getCell('B4').value=scope.account+' - '+scope.station;summary.getCell('B6').value=name.toUpperCase()+' '+year;
 starts.forEach((start,g)=>{summary.getCell(8,start).value=heading[g];for(let c=0;c<4;c++){const column=start+c,j=g*4+c;let total=0;for(let d=1;d<=31;d++){summary.getRow(d+9).hidden=d>last;const value=daily[d]?.[j]||0;total+=value;summary.getCell(d+9,column).value=d>last?null:{formula:'SUM('+byDay.get(d).map(s=>`'${s}'!${col(column)}${spec.total}`).join(',')+')',result:value};}summary.getCell(42,column).value={formula:`SUM(${col(column)}10:${col(column)}40)`,result:total};}});
 require('./hasReportFormatting').apply(summary,Object.fromEntries(starts.flatMap((c,i)=>summaryFormats[col(2+i*5)+'1']?[[col(c)+'8',summaryFormats[col(2+i*5)+'1']]]:[])));
 summary.pageSetup={...summary.pageSetup,orientation:'landscape',paperSize:5,fitToPage:true,fitToWidth:1,fitToHeight:1,printArea:'A1:'+col(starts.at(-1)+3)+'47'};
 if(references){const ref=book.addWorksheet('Contracted Hrs');ref.model={...structuredClone(references),id:ref.id,name:'Contracted Hrs',mergeCells:references.merges};}
 book.calcProperties.fullCalcOnLoad=true;return book;
}
module.exports={config,normalize,totals,workbook};
