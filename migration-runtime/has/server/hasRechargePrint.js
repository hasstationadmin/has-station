'use strict';

// Print the populated export worksheet, rather than the web editing form.
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function coordinate(address){const [,letters,row]=address.replace(/\$/g,'').match(/^([A-Z]+)(\d+)$/);return {row:+row,col:[...letters].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)};}
function color(value,fallback){return value?.argb?'#'+value.argb.slice(-6):fallback;}
function display(cell){
 const raw=cell.value,value=raw&&typeof raw==='object'&&('formula'in raw||'sharedFormula'in raw)?raw.result:raw;
 if(value==null)return '';
 if(value instanceof Date)return [value.getUTCMonth()+1,value.getUTCDate(),value.getUTCFullYear()].map((n,i)=>i<2?String(n).padStart(2,'0'):n).join('/');
 if(value?.richText)return value.richText.map(part=>part.text).join('');
 if(value?.text!=null)return value.text;
 if(typeof value==='number'&&/0\.00/.test(cell.numFmt||''))return value.toFixed(2);
 return typeof value==='object'?'':String(value);
}
function render(sheets){
 const pages=[];let pageRule;
 for(const sheet of sheets){
  const setup=sheet.pageSetup||{},landscape=setup.orientation==='landscape';
  const paper=[8.5,11];if(landscape)paper.reverse();
  const margin={left:.25,right:.25,top:.25,bottom:.25};
  pageRule||=`@page{size:Letter ${landscape?'landscape':'portrait'};margin:${margin.top}in ${margin.right}in ${margin.bottom}in ${margin.left}in}`;
  const area=(setup.printArea||`A1:${sheet.getColumn(sheet.columnCount).letter}${sheet.rowCount}`).split('&&')[0].replace(/^.*!/,'').split(':'),start=coordinate(area[0]),end=coordinate(area[1]||area[0]);
  const x={[start.col]:0},y={[start.row]:0};
  for(let c=start.col;c<=end.col;c++)x[c+1]=x[c]+(sheet.getColumn(c).hidden?0:Math.floor((sheet.getColumn(c).width||8.43)*7+5));
  for(let r=start.row;r<=end.row;r++)y[r+1]=y[r]+(sheet.getRow(r).hidden?0:(sheet.getRow(r).height||sheet.properties.defaultRowHeight||15)*96/72);
  const width=x[end.col+1],height=y[end.row+1],availableWidth=(paper[0]-margin.left-margin.right)*96,availableHeight=(paper[1]-margin.top-margin.bottom)*96;
  // Scale layout dimensions themselves. A transformed full-size worksheet still
  // overflows its page and makes browsers shrink the document a second time.
  const scale=Math.min(availableWidth/width,(availableHeight-1)/height);
  const merges=new Map((sheet.model.merges||[]).map(range=>{const [a,b]=range.split(':');return [a,coordinate(b||a)];}));
  const cells=[];
  for(let r=start.row;r<=end.row;r++)for(let c=start.col;c<=end.col;c++){
   const cell=sheet.getCell(r,c);if(cell.isMerged&&cell.master.address!==cell.address||sheet.getRow(r).hidden||sheet.getColumn(c).hidden)continue;
   const merged=merges.get(cell.address)||{row:r,col:c},bottom=Math.min(merged.row,end.row),right=Math.min(merged.col,end.col),font=cell.font||{},alignment=cell.alignment||{};
   const borders={top:cell.border?.top,left:cell.border?.left,bottom:sheet.getCell(bottom,c).border?.bottom,right:sheet.getCell(r,right).border?.right};
   const borderCss=Object.entries(borders).flatMap(([edge,border])=>border?.style?[`border-${edge}:${(/medium|thick/.test(border.style)?1.3:.65)*scale}pt ${/dash|dot/i.test(border.style)?'dashed':border.style==='double'?'double':'solid'} ${color(border.color,'#000')}`]:[]);
   const text=display(cell),fill=cell.fill?.pattern==='solid'?color(cell.fill.fgColor,'transparent'):'transparent';
   if(!text&&!borderCss.length&&fill==='transparent')continue;
   const style=[`left:${x[c]*scale}px`,`top:${y[r]*scale}px`,`width:${(x[right+1]-x[c])*scale}px`,`height:${(y[bottom+1]-y[r])*scale}px`,`background:${fill}`,...borderCss];
   // Excel lets left-aligned labels extend through empty neighboring cells.
   let textRight=right;
   if(text&&!merges.has(cell.address)&&!alignment.wrapText&&!alignment.shrinkToFit&&typeof cell.value==='string'&&(!alignment.horizontal||alignment.horizontal==='left')){
    while(textRight<end.col&&!display(sheet.getCell(r,textRight+1)))textRight++;
   }
   const textStyle=[`width:${(x[textRight+1]-x[c])*scale}px`,`padding:0 ${2*scale}px`,`font-family:${escape(font.name||'Arial')},sans-serif`,`font-size:${(font.size||11)*scale}pt`,`font-weight:${font.bold?700:400}`,`font-style:${font.italic?'italic':'normal'}`,`text-decoration:${font.underline?'underline':'none'}`,`color:${color(font.color,'#000')}`,`text-align:${alignment.horizontal||((typeof cell.value==='number'||cell.value instanceof Date)?'right':'left')}`,`white-space:${alignment.wrapText?'pre-wrap':'pre'}`,`justify-content:${alignment.vertical==='top'?'flex-start':alignment.vertical==='middle'?'center':'flex-end'}`];
   cells.push(`<div class="cell" data-address="${cell.address}" style="${style.join(';')}"><div class="text" data-shrink="${Boolean(alignment.shrinkToFit)}" style="${textStyle.join(';')}">${escape(text)}</div></div>`);
  }
  const left=setup.horizontalCentered?Math.max(0,(availableWidth-width*scale)/2):0;
  pages.push(`<section class="page" style="width:${availableWidth}px;height:${height*scale}px"><div class="worksheet" style="left:${left}px;width:${width*scale}px;height:${height*scale}px">${cells.join('')}</div></section>`);
 }
 return `<!doctype html><html><head><meta charset="utf-8"><title>Rechargeable Hours</title><style>${pageRule}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#000}.page{position:relative;break-after:page;break-inside:avoid}.page:last-child{break-after:auto}.worksheet{position:absolute;top:0;transform-origin:top left}.cell{position:absolute;overflow:visible}.text{height:100%;display:flex;flex-direction:column;padding:0 2px;line-height:1.05;overflow:hidden;overflow-wrap:normal}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${pages.join('')}</body></html>`;
}
module.exports={render,display};
