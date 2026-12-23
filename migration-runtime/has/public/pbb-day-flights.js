// Flights of one day: cancel a scheduled flight or add one for that date only.
// Shared by the PBB coverage calendars (QA and PBB dashboard) and the calendar in Jet Bridge Config, so both edit the same data.
// data: {station, account, accountFlights, offFlights, extraFlights, canMarkFlights}
window.pbbDayFlights=(()=>{
 const esc=value=>escapeHtml(value),REASONS={none:'No flight',cancelled:'Cancelled'},NAMES={arrival:'Arrival',departure:'Departure'};
 const same=(a,b)=>a.type===b.type&&a.flightNo===b.flightNo;
 // Weekly flights of that weekday plus the ones added for the date, in time order.
 function flightsOn(data,date,type){const weekday=new Date(date+'T12:00:00Z').getUTCDay()||7;return [...(data.accountFlights||[]).filter(f=>f.type===type&&(f.days||[]).includes(weekday)),...(data.extraFlights||[]).filter(f=>f.type===type&&f.date===date).map(f=>({...f,extra:true}))].sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')||a.flightNo.localeCompare(b.flightNo));}
 const offMark=(data,date,f)=>(data.offFlights||[]).find(o=>o.date===date&&same(o,f));
 // options: types (one or both directions), state(flight) -> [class, text] or null, onChange(data) after each save, onView() for a View checklists button, onClose().
 function open(data,date,{types=['arrival','departure'],state=()=>null,onChange=()=>{},onView=null,onClose=()=>{}}={}){
  let d=data,asking=null,adding=null,saving=false,error='';const both=types.length>1,{station,account}=d,edit=!!d.canMarkFlights;
  const dialog=document.createElement('dialog');dialog.className='pbb-day-dialog';dialog.setAttribute('aria-labelledby','pbb-day-title');document.body.append(dialog);
  const title=new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
  // Regular flights of this direction that do not fly this day, offered with their usual time.
  const others=type=>(d.accountFlights||[]).filter(f=>f.type===type&&!flightsOn(d,date,type).some(x=>x.flightNo===f.flightNo));
  const item=f=>{const off=offMark(d,date,f),ask=!!asking&&same(asking,f),mark=state(f),key=f.type+'-'+f.flightNo,attrs=`data-type="${f.type}" data-flight="${esc(f.flightNo)}"`,busy=saving?'disabled':'';
   return `<li class="${off?'is-off':ask?'is-asking':''}"><label><input type="checkbox" ${attrs} data-focus="${esc(key)}" ${off||ask?'':'checked'} ${edit&&!saving?'':'disabled'}><strong>${esc(f.flightNo)}</strong><time>${esc(f.time||'—')}</time>${off||mark?`<span class="pbb-day-state is-${off?'off':esc(mark[0])}">${esc(off?REASONS[off.reason]||'Not counted':mark[1])}</span>`:''}</label>`
    +(ask?`<div class="pbb-day-reasons" role="group" aria-label="Why did ${esc(f.flightNo)} not operate?">${Object.entries(REASONS).map(([k,v])=>`<button type="button" data-reason="${k}" data-focus="${k}" ${busy}>${v}</button>`).join('')}</div>`:'')
    +(off?`<small>Not counted · ${esc(off.by)}</small>`:'')
    +(f.extra?`<small>Added for this day · ${esc(f.by)}${edit?` <button type="button" data-remove ${attrs} data-focus="remove-${esc(key)}" aria-label="Remove ${esc(f.flightNo)}" ${busy}>Remove</button>`:''}</small>`:'')+'</li>';};
  const form=()=>`<form class="pbb-day-add">${both?`<div class="pbb-day-types" role="group" aria-label="Direction">${types.map(type=>`<button type="button" data-add-type="${type}" data-focus="type-${type}" aria-pressed="${adding.type===type}">${NAMES[type]}</button>`).join('')}</div>`:''}<label>Flight number<input data-add="flightNo" data-focus="add-flight" list="pbb-day-numbers" maxlength="10" autocomplete="off" autocapitalize="characters" value="${esc(adding.flightNo)}"></label><label>${adding.type==='arrival'?'STA':'STD'}<input type="time" data-add="time" data-focus="add-time" value="${esc(adding.time)}"></label><datalist id="pbb-day-numbers">${others(adding.type).map(f=>`<option value="${esc(f.flightNo)}">`).join('')}</datalist><div class="pbb-day-buttons"><button type="submit" data-focus="add-save" ${saving?'disabled':''}>Add</button><button type="button" data-add-cancel>Cancel</button></div></form>`;
  const draw=()=>{const focus=dialog.contains(document.activeElement)?document.activeElement.dataset.focus:'';
   dialog.innerHTML=`<header><div><h2 id="pbb-day-title">${esc(title)}${both?'':' · '+NAMES[types[0]]}</h2><p>${esc(station+' / '+account)}${edit?' · Untick a flight that did not operate, or add one':''}</p></div><button type="button" data-close data-focus="close" aria-label="Close">×</button></header>`
    +types.map(type=>`${both?`<h3 class="is-${type}">${NAMES[type]}s</h3>`:''}<ul>${flightsOn(d,date,type).map(item).join('')||'<li class="is-empty">No flights on this day.</li>'}</ul>`).join('')
    +(edit&&adding?form():'')+`<p class="pbb-day-error" role="alert">${esc(error)}</p><div class="pbb-day-buttons">${edit&&!adding?'<button type="button" data-add-open data-focus="add-open">+ Add flight</button>':''}${onView?'<button type="button" data-view data-focus="view">View checklists</button>':''}</div>`;
   if(focus)dialog.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus();};
  const send=async(path,body,apply)=>{if(saving)return;saving=true;error='';draw();
   try{const saved=await apiJson('/has-pbb-api/dashboard/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({station,account,date,...body})}),others=x=>!(x.date===date&&same(x,saved));
    d={...d,offFlights:(d.offFlights||[]).filter(others),extraFlights:d.extraFlights||[]};d=apply(d,saved,others);asking=null;adding=null;
    try{localStorage.setItem('has-pbb-schedule-revision',String(Date.now()));}catch{}
    onChange(d);
   }catch(e){error=e.message.replace(/^HTTP \d+[^:]*: /,'');}
   saving=false;draw();};
  const mark=(f,reason)=>send('flight-off',{type:f.type,flightNo:f.flightNo,reason},(next,saved)=>saved.reason?{...next,offFlights:[...next.offFlights,saved]}:next);
  const extra=(f,remove)=>send('flight-extra',{type:f.type,flightNo:f.flightNo,time:f.time,remove},(next,saved,others)=>({...next,extraFlights:[...next.extraFlights.filter(others),...(saved.removed?[]:[saved])]}));
  dialog.addEventListener('input',event=>{const field=event.target.dataset.add;if(!field||!adding)return;adding[field]=event.target.value;
   if(field==='flightNo'&&!adding.time){const usual=others(adding.type).find(f=>f.flightNo===adding.flightNo.replace(/\s+/g,'').toUpperCase())?.time;if(usual)dialog.querySelector('[data-add=time]').value=adding.time=usual;}});
  dialog.addEventListener('submit',event=>{event.preventDefault();if(adding)extra(adding,false);});
  dialog.addEventListener('change',event=>{const box=event.target.closest('input[data-flight]');if(!box)return;const f={type:box.dataset.type,flightNo:box.dataset.flight};error='';
   if(!box.checked){asking=f;draw();dialog.querySelector('[data-reason]')?.focus();}
   else if(offMark(d,date,f))mark(f,null);
   else{asking=null;draw();}});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();return;}
   const button=event.target.closest('button');if(!button)return;const data=button.dataset;
   if(data.reason)mark(asking,data.reason);
   else if('remove' in data)extra({type:data.type,flightNo:data.flight,time:''},true);
   else if('addOpen' in data){adding={type:types[0],flightNo:'',time:''};error='';draw();dialog.querySelector('[data-add=flightNo]').focus();}
   else if(data.addType){adding.type=data.addType;draw();}
   else if('addCancel' in data){adding=null;error='';draw();dialog.querySelector('[data-add-open]').focus();}
   else if('close' in data)dialog.close();
   else if('view' in data){dialog.close();onView();}});
  dialog.addEventListener('close',()=>{dialog.remove();onClose();});
  draw();dialog.showModal();
 }
 return {open,flightsOn,offMark};
})();
