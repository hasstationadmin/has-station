const {render,display}=require('./hasRechargePrint');
const cache=new Map();
function remove(key){const item=cache.get(key);if(item){clearTimeout(item.timer);cache.delete(key);}}
async function workbookPages(file,month=""){
 const key=file.id+':'+file.sha256+':'+month,existing=cache.get(key);if(existing&&existing.until>Date.now())return existing.pages;
 const Excel=require('exceljs'),book=new Excel.Workbook();await book.xlsx.load(file.content);
 const pages=book.worksheets.filter(s=>s.state==='visible').map((sheet,index)=>{
  if(sheet.rowCount>5000||sheet.columnCount>128)throw Object.assign(Error('This workbook is too large to preview. Please download it.'),{status:422});
  const area=String(sheet.pageSetup.printArea||'').replace(/\$/g,'');for(const match of area.matchAll(/([A-Z]+)(\d+)/g)){const column=[...match[1]].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);if(column>128||+match[2]>5000)throw Object.assign(Error('This worksheet print area is too large to preview. Please download it.'),{status:422});}
  const html=render([sheet]),size=html.match(/class="page" style="width:([\d.]+)px;height:([\d.]+)px/);return {index,name:sheet.name,fields:describe(sheet,month),html,width:size?+size[1]:1008,height:size?+size[2]:760};
 });
 if(JSON.stringify(pages).length<12e6){for(const [id,item] of cache)if(item.until<=Date.now())remove(id);remove(key);while(cache.size>=2)remove(cache.keys().next().value);const item={until:Date.now()+60000,pages};item.timer=setTimeout(()=>{if(cache.get(key)===item)remove(key);},60000);item.timer.unref?.();cache.set(key,item);}return pages;
}
function describe(sheet,month){
 const read=(row,column)=>String(display(sheet.getCell(row,column))??'').replace(/\s+/g,' ').trim();
 const fields=[],daily=/^(\d{1,2})(?:-(\d+))?$/.exec(sheet.name),date=day=>{const [year,m]=month.split('-').map(Number);return year&&m?new Date(Date.UTC(year,m-1,day)).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'Day '+day;};
 let header=0;for(let row=1;row<=Math.min(sheet.rowCount,30);row++)if(/^(date|day|name|employee name)$/i.test(read(row,1)))header=row;
 const standard={F7:'Date',B9:'Flight number',F9:'STA',I9:'STD',M9:'Flight number',P9:'STA',S9:'STD',B10:'Delay code',F10:'ATA',I10:'ATD',M10:'Delay code',P10:'ATA',S10:'ATD',B12:'Flight number',F12:'STA',I12:'STD',M12:'Flight number',P12:'STA',S12:'STD',B13:'Delay code',F13:'ATA',I13:'ATD',M13:'Delay code',P13:'ATA',S13:'ATD',A16:'Reason for delay / recharge',B15:'Reason for delay / recharge',A17:'Recharge remarks',A18:'Recharge remarks',A19:'Recharge remarks'};
 const alternate={H4:'Date',B6:'Flight number',H6:'STA',M6:'STD',B7:'Delay code',H7:'ATA',M7:'ATD',B9:'Flight number',H9:'STA',M9:'STD',B10:'Delay code',H10:'ATA',M10:'ATD',B12:'Reason for delay / recharge'};
 const compact=daily&&header>0&&header<20,details=compact?alternate:standard,flight=read(compact?6:9,2);
 const groupAt=column=>{const direct=read(header-1,column);if(direct||!read(header,column))return direct;let start=column,end=column;while(start>2&&read(header,start-1))start--;while(end<sheet.columnCount&&read(header,end+1))end++;for(let col=start;col<=end;col++){const value=read(header-1,col);if(value)return value;}return '';};
 for(let row=1;row<=sheet.rowCount;row++)for(let col=1;col<=sheet.columnCount;col++){
  const cell=sheet.getCell(row,col);if(cell.isMerged&&cell.master.address!==cell.address||sheet.getRow(row).hidden||sheet.getColumn(col).hidden)continue;
  const value=read(row,col),address=cell.address;let label,day=null;
  if(daily){
   day=Number(daily[1]);const context=[date(day),flight,daily[2]?'Charge '+daily[2]:''].filter(Boolean);
   if(details[address])label=[...context,details[address]].join(' · ');
   else if(header&&row>header){
    const name=read(row,1),category=read(header,col),group=groupAt(col);
    if(!name&&!value)continue;
    label=[...context,name||'Recharge hours',...[...new Set([group,category].filter(Boolean))]].join(' · ');
   }
  }else if(header&&row>header){
   const raw=read(row,1),numeric=Number(raw);day=Number.isInteger(numeric)&&numeric>=1&&numeric<=31?numeric:null;
   if(day==null&&!/total|week/i.test(raw+' '+read(row,2)))continue;
   const context=day?date(day):raw||read(row,2),category=col===1?'Date':read(header,col),group=col>1?read(header-1,col):'';if(!category&&!group)continue;
   label=[context,col>2&&/flt|flight/i.test(read(header,2))?read(row,2):'',...[...new Set([group,category].filter(Boolean))]].filter(Boolean).join(' · ');
  }
  if(label)fields.push({sheet:sheet.name,address,label,value,day});
 }
 return fields;
}
module.exports={workbookPages,describe};
