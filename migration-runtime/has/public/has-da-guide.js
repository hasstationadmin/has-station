(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.hasDaGuide=api;})(globalThis,()=>{
 const labels={D:'A/C Type',E:'STA',F:'ATA',G:'STD',H:'ATD',I:'Airborne',J:'Delay Code / Reason',K:'PAX CNT',L:'# Flights'};
 const present=value=>value!=null&&String(value).trim()!=='';
 function minutes(value){
  if(!present(value))return null;
  if(typeof value==='number')return Number.isFinite(value)&&value>=0&&value<1?Math.round(value*1440)%1440:null;
  const match=String(value).trim().match(/^(\d{1,2}):(\d{2})$/);return match&&+match[1]<24&&+match[2]<60?+match[1]*60+ +match[2]:null;
 }
 function assess(model,calculatedValues){
  if(model?.kind!=='da')return {rows:[],complete:0,incomplete:0};
  const calculated=calculatedValues||(typeof module==='object'&&module.exports?require('./has-report-math'):globalThis.hasReportMath).calculate(model.cells);
  const value=address=>model.cells[address]?.formula?calculated[address]:model.cells[address]?.value;
  const rows=[];
  for(const day of model.days)for(let row=day.start;row<=day.end;row++){
   if(![...'CDEFGHIJKLM'].some(c=>present(value(c+row))))continue;
   const required=[];
   if(present(value('E'+row)))required.push('F');
   if(present(value('G'+row)))required.push('H','I','K');
   // A flight with neither STA nor STD (e.g. Flight Config without times) is not complete: one of them is needed first.
   if(present(value('C'+row))&&!present(value('E'+row))&&!present(value('G'+row)))required.push('E','G');
   const std=minutes(value('G'+row)),atd=minutes(value('H'+row));let delay=std===null||atd===null?0:atd-std;if(delay< -720)delay+=1440;
   if(delay>0)required.push('J');required.push('D');
   const missing=required.filter(c=>{const v=value(c+row);return !present(v)||['F','H','I'].includes(c)&&minutes(v)===null||c==='K'&&(!Number.isSafeInteger(Number(v))||Number(v)<0);}).map(c=>({address:c+row,label:labels[c]}));
   rows.push({row,day:day.day,flight:String(value('C'+row)||'Flight'),missing,complete:missing.length===0});
  }
  const sharedMissing=[];
  for(const day of model.days){
   if(!rows.some(row=>row.day===day.day&&(present(value('E'+row.row))||present(value('G'+row.row)))))continue;
   const addresses=[];for(let row=day.start;row<=day.end;row++)if(model.cells['L'+row])addresses.push('L'+row);
   const hasCount=addresses.some(address=>{const v=value(address);return present(v)&&Number.isSafeInteger(Number(v))&&Number(v)>=0;});
   if(!hasCount&&addresses.length)sharedMissing.push({address:addresses[0],label:'# Flights'});
  }
  return {rows,sharedMissing,complete:rows.filter(r=>r.complete).length,incomplete:rows.filter(r=>!r.complete).length};
 }

 let cachedTable,cellNodes=new Map(),previous=new Map();
 function refresh(model,editor,calculated){
  const table=model?.kind==='da'?editor.querySelector('table[data-kind="da"]'):null;
  if(table!==cachedTable){for(const [address] of previous){const node=cellNodes.get(address);node?.classList.remove('da-missing');}cachedTable=table;previous=new Map();cellNodes=new Map(table?[...table.querySelectorAll('[data-cell]')].map(node=>[node.dataset.cell,node]):[]);}
  if(!table)return;
  const result=assess(model,calculated),missing=new Map([...result.rows.flatMap(row=>row.missing),...(result.sharedMissing||[])].map(item=>[item.address,item.label]));
  for(const [address] of previous)if(!missing.has(address)){const node=cellNodes.get(address);node?.classList.remove('da-missing');node?.querySelector('[data-cell-input]')?.removeAttribute('aria-required');}
  for(const [address] of missing)if(!previous.has(address)){const node=cellNodes.get(address);node?.classList.add('da-missing');node?.querySelector('[data-cell-input]')?.setAttribute('aria-required','true');}
  previous=missing;
 }
 return {assess,minutes,refresh};
});
