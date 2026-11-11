const {render}=require('./hasRechargePrint');
const cache=new Map();
function remove(key){const item=cache.get(key);if(item){clearTimeout(item.timer);cache.delete(key);}}
async function workbookPages(file){
 const key=file.id+':'+file.sha256,existing=cache.get(key);if(existing&&existing.until>Date.now())return existing.pages;
 const Excel=require('exceljs'),book=new Excel.Workbook();await book.xlsx.load(file.content);
 const pages=book.worksheets.filter(s=>s.state==='visible').map((sheet,index)=>{
  if(sheet.rowCount>5000||sheet.columnCount>128)throw Object.assign(Error('This workbook is too large to preview. Please download it.'),{status:422});
  const area=String(sheet.pageSetup.printArea||'').replace(/\$/g,'');for(const match of area.matchAll(/([A-Z]+)(\d+)/g)){const column=[...match[1]].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);if(column>128||+match[2]>5000)throw Object.assign(Error('This worksheet print area is too large to preview. Please download it.'),{status:422});}
  const html=render([sheet]),size=html.match(/class="page" style="width:([\d.]+)px;height:([\d.]+)px/);return {index,name:sheet.name,html,width:size?+size[1]:1008,height:size?+size[2]:760};
 });
 if(JSON.stringify(pages).length<12e6){for(const [id,item] of cache)if(item.until<=Date.now())remove(id);remove(key);while(cache.size>=2)remove(cache.keys().next().value);const item={until:Date.now()+60000,pages};item.timer=setTimeout(()=>{if(cache.get(key)===item)remove(key);},60000);item.timer.unref?.();cache.set(key,item);}return pages;
}
module.exports={workbookPages};
