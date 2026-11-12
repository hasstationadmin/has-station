(() => {
 const el=(tag,text,className)=>{
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(className)node.className=className;
  return node;
 };
 const button=(text,action,className)=>{
  const node=el('button',text,className);node.type='button';node.onclick=action;return node;
 };
 const total=values=>(values||[]).reduce((sum,value)=>sum+(Number(value)||0),0);
 const hours=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(value)+' h';

 function summary({root,table,state,last,openDay}){
  const section=el('section',undefined,'recharge-mobile-summary');
  section.setAttribute('aria-label','Rechargeable hours by date');
  const head=el('div',undefined,'recharge-mobile-summary-head');
  const totalHours=Array.from({length:last},(_,i)=>total(state.totals?.[i+1])).reduce((sum,value)=>sum+value,0);
  const monthTotal=el('div',undefined,'recharge-mobile-month-total');
  monthTotal.append(el('span','Month total'),el('strong',hours(totalHours)));
  const switchView=button('Show table',()=>{
   const tableVisible=root.classList.toggle('recharge-mobile-table-view');
   switchView.textContent=tableVisible?'Show dates':'Show table';
   switchView.setAttribute('aria-pressed',String(tableVisible));
   if(!tableVisible)renderDates();
  });
  switchView.setAttribute('aria-pressed','false');head.append(monthTotal,switchView);
  const list=el('div',undefined,'recharge-mobile-days');
  function renderDates(){
   list.replaceChildren();
   for(let day=1;day<=last;day++){
    const entries=state.entries.filter(entry=>entry.day===day);
    const flights=state.dayFlights?.[day]??([...new Set(entries.map(entry=>entry.flight).filter(Boolean))].join(' / ')||state.defaultFlight||'');
    const date=new Date(state.month+'-'+String(day).padStart(2,'0')+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
    const item=button('',()=>openDay(day),'recharge-mobile-day');item.dataset.rechargeMobileDay=String(day);
    const text=el('span',undefined,'recharge-mobile-day-text');
    text.append(el('strong',date),el('small',[flights,entries.length?entries.length+' '+(entries.length===1?'charge':'charges'):''].filter(Boolean).join(' · ')||'No charge'));
    item.append(text,el('span',hours(total(state.totals?.[day])),'recharge-mobile-day-hours'),el('span','›','recharge-mobile-chevron'));
    list.append(item);
   }
  }
  renderDates();
  section.append(head,list);table.before(section);
  const scroll=el('div',undefined,'recharge-month-scroll');table.before(scroll);scroll.append(table);
 }

 function limitEmpty(items,addAfter,label,hasValue){
  if(!items.length)return;
  const hide='recharge-mobile-extra';
  const showFirst=items.every(item=>!hasValue(item));
  for(const [index,item] of items.entries())if(!hasValue(item)&&!(index===0&&showFirst))item.classList.add(hide);
  const add=button(label,()=>{
   const next=items.find(item=>item.classList.contains(hide));
   if(!next)return;
   next.classList.remove(hide);
   add.hidden=!items.some(item=>item.classList.contains(hide));
   next.querySelector('input,textarea')?.focus();
  },'recharge-mobile-add');
  add.hidden=!items.some(item=>item.classList.contains(hide));addAfter.after(add);
 }

 function editor(sheet){
  const flights=sheet.querySelector('.recharge-details-flights');
  if(flights){
   const blocks=[...flights.querySelectorAll('.recharge-details-flight')];
   blocks.forEach((block,index)=>block.append(el('strong','Flight '+(index+1),'recharge-mobile-flight-title')));
   limitEmpty(blocks,flights,'+ Add flight',block=>[...block.querySelectorAll('input')].some(input=>input.value.trim()));
  }
  const scroll=sheet.querySelector('.recharge-hours-scroll');
  if(scroll){
   const rows=[...scroll.querySelectorAll('[data-charge-row]')];
   limitEmpty(rows,scroll,'+ Add person',row=>[...row.querySelectorAll('input')].some(input=>input.value.trim()));
  }
 }
 window.hasRechargeMobile={summary,editor};
})();
