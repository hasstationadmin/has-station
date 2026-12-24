(() => {
// PBB daily account tables (Arrival / Departure): folded by default, header toggles them.
const pbbMatrixOpen=new Set();
// Phone only: station bar cards (Arrival / Departure by station) fold like the daily tables; folded by default.
const pbbBarsOpen=new Set();
{const toggle=head=>{const card=head.closest('.pbb-bars-card');if(!card||!matchMedia('(max-width: 700px)').matches)return;const open=card.classList.toggle('is-collapsed')===false;head.setAttribute('aria-expanded',String(open));const leg=card.dataset.barsLeg;if(open)pbbBarsOpen.add(leg);else pbbBarsOpen.delete(leg);};
 document.addEventListener('click',event=>{const head=event.target.closest?.('.pbb-bars-card>.pbb-cal-head');if(head)toggle(head);});
 document.addEventListener('keydown',event=>{if(event.key!=='Enter'&&event.key!==' ')return;const head=event.target.closest?.('.pbb-bars-card>.pbb-cal-head');if(head){event.preventDefault();toggle(head);}});}
{const toggle=head=>{const card=head.closest('.pbb-matrix-card');if(!card)return;const open=card.classList.toggle('is-collapsed')===false;head.setAttribute('aria-expanded',String(open));const leg=card.dataset.matrixLeg;if(open)pbbMatrixOpen.add(leg);else pbbMatrixOpen.delete(leg);};
 document.addEventListener('click',event=>{const head=event.target.closest?.('.pbb-matrix-card>.pbb-cal-head');if(head)toggle(head);});
 document.addEventListener('keydown',event=>{if(event.key!=='Enter'&&event.key!==' ')return;const head=event.target.closest?.('.pbb-matrix-card>.pbb-cal-head');if(head){event.preventDefault();toggle(head);}});}

 // IAH, ATL, DFW and AUS have no PBB ID: confirmed training is stored with the same marker as /pbb-terminal-license.js.
 const PBB_TRAINING_ID='TRAINING-CONFIRMED',PBB_TRAINING_EXPIRY='9999-12-31',PBB_TRAINING_LABEL='Training completion confirmed.',pbbTrainingStation=station=>['IAH','ATL','DFW','AUS'].includes(String(station||'').trim().toUpperCase());
 const $=id=>document.getElementById(id),esc=escapeHtml;let timer,chartObserver,requestVersion=0,dashboardRecords=[],dashboardData=null;
 // qaLayout: QA coverage layout (both pages). qa: QA data and permissions (qa.html only; the PBB dashboard page sets data-pbb-mode="dashboard").
 const qaLayout=document.body.classList.contains('qa-workspace'),qa=qaLayout&&document.body.dataset.pbbMode!=='dashboard';
 const scopeNav=document.createElement('div');scopeNav.className='qa-scope-nav';scopeNav.hidden=true;if(qaLayout)$('dashboard-form').append(scopeNav);
 const monthNav=document.createElement('nav');monthNav.className='has-month-navigation';monthNav.setAttribute('aria-label','Checklist month');monthNav.innerHTML='<button type="button" data-month-step="-1" aria-label="Previous month">‹</button><label><input type="month" id="dashboard-month" aria-label="Checklist month"></label><button type="button" data-month-step="1" aria-label="Next month">›</button><span id="dashboard-month-label" aria-live="polite"></span>';$('dashboard-form').classList.add('has-month-in-form');$('dashboard-form').append(monthNav);window.hasDateRange?.attach($('dashboard-start'),$('dashboard-end'),()=>$('dashboard-form').requestSubmit());
 // The date card is part of the page title card (one box), shown together with the dashboard.
 {const intro=$('dashboard-panel').parentElement.querySelector('.has-page-intro');if(intro){intro.append($('dashboard-form'));$('dashboard-form').classList.add('in-intro');}}
 function setMonth(value){if(!/^\d{4}-\d{2}$/.test(value))return;const [year,month]=value.split('-').map(Number);if(year<1900||year>9998||month<1||month>12)return;$('dashboard-start').value=value+'-01';$('dashboard-end').value=value+'-'+new Date(Date.UTC(year,month,0)).getUTCDate();replayCharge=true;load();}
 monthNav.querySelectorAll('[data-month-step]').forEach(button=>button.onclick=()=>{const value=$('dashboard-start').value||new Date().toISOString().slice(0,10);const date=new Date(value+'T12:00:00Z');date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+Number(button.dataset.monthStep));setMonth(date.toISOString().slice(0,7));});$('dashboard-month').onchange=event=>setMonth(event.target.value);

 if(qaLayout){
  if(qa)document.title='QA · PBB';
  $('dashboard-station').closest('label').hidden=true;
  $('dashboard-account').closest('label').hidden=true;
 }
 if(document.querySelector('.menu-toggle')){
  const toggle=document.querySelector('.menu-toggle'),scrim=document.querySelector('.sidebar-scrim');
  const show=open=>{document.body.classList.toggle('sidebar-open',open);toggle.setAttribute('aria-expanded',String(open));scrim.hidden=!open;};
  toggle.onclick=()=>show(scrim.hidden);
  scrim.onclick=()=>{show(false);toggle.focus();};
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!scrim.hidden)scrim.onclick();});
 }
 if(qa)$('qa-account-settings').onclick=async()=>{
  const trigger=$('qa-account-settings');trigger.disabled=true;
  try{
   const policy=await apiJson('/has-pbb-api/dashboard/qa-accounts'),key=scope=>scope.station+'/'+scope.account,hidden=new Set(policy.hidden.map(key));
   const dialog=document.createElement('dialog');dialog.className='qa-account-dialog';dialog.setAttribute('aria-labelledby','qa-account-title');
   dialog.innerHTML=`<form><header><div><h2 id="qa-account-title">Accounts shown in QA</h2><p>Choose which accounts appear in QA coverage and totals.</p></div><button type="button" data-qa-close aria-label="Close account settings">×</button></header><div class="qa-account-controls"><label>Station<select data-qa-settings-station><option value="">All stations</option>${[...new Set(policy.accounts.map(scope=>scope.station))].map(station=>`<option>${esc(station)}</option>`).join('')}</select></label><label>Find account<input type="search" data-qa-settings-search placeholder="Search accounts"></label></div><div class="qa-account-choices"></div><p data-qa-settings-status role="status" aria-live="polite"></p><footer><button type="button" data-qa-cancel>Cancel</button><button type="submit" class="primary">Save settings</button></footer></form>`;
   document.body.append(dialog);let saving=false,dirty=false;
   const close=()=>{if(!saving&&(!dirty||confirm('Discard unsaved account display changes?')))dialog.close();};
   dialog.querySelector('[data-qa-close]').onclick=close;dialog.querySelector('[data-qa-cancel]').onclick=close;
   dialog.oncancel=event=>{if(saving||dirty&&!confirm('Discard unsaved account display changes?'))event.preventDefault();};
   dialog.addEventListener('close',()=>{dialog.remove();trigger.focus();},{once:true});
   const render=()=>{const station=dialog.querySelector('select').value,search=dialog.querySelector('input[type=search]').value.trim().toLowerCase();dialog.querySelector('.qa-account-choices').innerHTML=policy.accounts.filter(scope=>(!station||scope.station===station)&&key(scope).toLowerCase().includes(search)).map(scope=>`<label><input type="checkbox" data-qa-account="${esc(key(scope))}" ${hidden.has(key(scope))?'':'checked'}><strong>${esc(scope.account)}</strong><small>${esc(scope.station)}</small></label>`).join('')||'<p>No matching accounts.</p>';};
   dialog.querySelector('select').onchange=render;dialog.querySelector('input[type=search]').oninput=render;
   dialog.querySelector('.qa-account-choices').onchange=event=>{const checkbox=event.target.closest('[data-qa-account]');if(!checkbox)return;if(checkbox.checked)hidden.delete(checkbox.dataset.qaAccount);else hidden.add(checkbox.dataset.qaAccount);dirty=true;};
   dialog.querySelector('form').onsubmit=async event=>{event.preventDefault();if(saving)return;saving=true;dialog.querySelectorAll('button,input,select').forEach(element=>element.disabled=true);try{
    await apiJson('/has-pbb-api/dashboard/qa-accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:policy.revision,hidden:policy.accounts.filter(scope=>hidden.has(key(scope)))})});
    dirty=false;dialog.close();await refreshScheduleTotals();
   }catch(error){dialog.querySelector('[data-qa-settings-status]').textContent=error.message;}finally{saving=false;dialog.querySelectorAll('button,input,select').forEach(element=>element.disabled=false);}};
   render();dialog.showModal();
  }catch(error){$('has-status').textContent=error.message;}finally{trigger.disabled=false;}
 };
 // OPS duties: which roles LAX/OPS does for the airline accounts. Only shown to LAKE; the server checks it too.
 async function editOpsDuties(trigger){
  trigger.disabled=true;
  try{
   const path='/has-pbb-api/dashboard/ops-duty',data=await apiJson(path),ROLES={driver:'Driver',spotter:'Spotter'},TYPES={arrival:'Arrivals',departure:'Departures'};
   // key account/type/role -> null (all flights) or a Set of flight numbers.
   const duties=new Map(data.rules.map(rule=>[[rule.account,rule.type,rule.role].join('/'),rule.flights&&new Set(rule.flights)]));
   const count=account=>[...duties].filter(([key,flights])=>key.startsWith(account+'/')&&(!flights||flights.size)).length;
   let account=data.accounts.find(count)||data.accounts[0],saving=false,dirty=false;
   const dialog=document.createElement('dialog');dialog.className='qa-account-dialog ops-duty-dialog';dialog.setAttribute('aria-labelledby','ops-duty-title');
   dialog.innerHTML=`<form><header><div><h2 id="ops-duty-title">OPS duties</h2><p>Tick what LAX/OPS does. It counts in the OPS box and no longer in the airline account.</p></div><button type="button" data-ops-close aria-label="Close OPS duties">×</button></header><div class="ops-duty-accounts" role="group" aria-label="Account"></div><div class="ops-duty-flights"></div><p data-ops-status role="status" aria-live="polite"></p><footer><button type="button" data-ops-cancel>Cancel</button><button type="submit" class="primary">Save</button></footer></form>`;
   document.body.append(dialog);
   const box=(type,role,flight,label)=>{const flights=duties.get([account,type,role].join('/')),all=flights===null;return `<label class="ops-duty-check"><input type="checkbox" data-type="${type}" data-role="${role}" data-flight="${esc(flight)}" aria-label="${esc(label+' '+ROLES[role])}" ${all||flights?.has(flight)?'checked':''} ${flight&&all?'disabled':''}><span>${ROLES[role]}</span></label>`;};
   const row=(type,flight,name,time)=>`<li class="${flight?'':'is-all'}"><strong>${esc(name)}</strong><time>${esc(time)}</time>${Object.keys(ROLES).map(role=>box(type,role,flight,name)).join('')}</li>`;
   const draw=()=>{const focus=dialog.contains(document.activeElement)?document.activeElement.dataset:{};
    dialog.querySelector('.ops-duty-accounts').innerHTML=data.accounts.map(name=>`<button type="button" data-account="${esc(name)}" class="${count(name)?'has-duty':''}" aria-pressed="${name===account}">${esc(name)}</button>`).join('');
    dialog.querySelector('.ops-duty-flights').innerHTML=Object.entries(TYPES).map(([type,title])=>{const own=data.flights.filter(f=>f.account===account&&f.type===type).sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')),saved=['driver','spotter'].flatMap(role=>[...duties.get([account,type,role].join('/'))||[]]);
     // A saved flight that left Flight Config stays visible, so it can be unticked.
     const gone=[...new Set(saved)].filter(no=>!own.some(f=>f.flightNo===no));
     return `<section><h3>${title}</h3><ul>${row(type,'','All '+title.toLowerCase(),'')}${own.map(f=>row(type,f.flightNo,f.flightNo,f.time||'—')).join('')}${gone.map(no=>row(type,no,no,'Not in schedule')).join('')}</ul></section>`;}).join('');
    if(focus.account)dialog.querySelector(`[data-account="${CSS.escape(focus.account)}"]`)?.focus();
    else if(focus.role)dialog.querySelector(`[data-type="${focus.type}"][data-role="${focus.role}"][data-flight="${CSS.escape(focus.flight)}"]`)?.focus();};
   const close=()=>{if(!saving&&(!dirty||confirm('Discard unsaved OPS duties?')))dialog.close();};
   dialog.querySelector('[data-ops-close]').onclick=close;dialog.querySelector('[data-ops-cancel]').onclick=close;
   dialog.oncancel=event=>{if(saving||dirty&&!confirm('Discard unsaved OPS duties?'))event.preventDefault();};
   dialog.addEventListener('close',()=>{dialog.remove();$('dashboard-results').querySelector('[data-ops-duties]')?.focus();},{once:true});
   dialog.querySelector('.ops-duty-accounts').onclick=event=>{const button=event.target.closest('[data-account]');if(button){account=button.dataset.account;draw();}};
   dialog.querySelector('.ops-duty-flights').onchange=event=>{const {type,role,flight}=event.target.dataset,key=[account,type,role].join('/'),on=event.target.checked;dirty=true;
    if(!flight){if(on)duties.set(key,null);else duties.delete(key);}
    else{const flights=duties.get(key)||new Set();if(on)flights.add(flight);else flights.delete(flight);if(flights.size)duties.set(key,flights);else duties.delete(key);}
    draw();};
   dialog.querySelector('form').onsubmit=async event=>{event.preventDefault();if(saving)return;saving=true;const buttons=dialog.querySelectorAll('footer button,header button');buttons.forEach(b=>b.disabled=true);
    try{const rules=[...duties].map(([key,flights])=>{const [name,type,role]=key.split('/');return {account:name,type,role,flights:flights&&[...flights]};});
     await apiJson(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:data.revision,rules})});
     dirty=false;dialog.close();await refreshScheduleTotals();$('has-status').textContent='OPS duties saved.';
    }catch(error){dialog.querySelector('[data-ops-status]').textContent=error.message;}finally{saving=false;buttons.forEach(b=>b.disabled=false);}};
   draw();dialog.showModal();
  }catch(error){$('has-status').textContent=error.message;}finally{trigger.disabled=false;}
 }
 // Today counts the flights already started (completed, Spotter only or Driver only); today's flights not started yet (and any later day) are left out of every rate.
 const ptToday=d=>d.drivers?.today||new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
 // Signed name, or the person who took the role but has not signed yet.
 // The LAX/OPS box sits after the airline accounts.
 const opsLast=(a,b)=>Number(a==='OPS')-Number(b==='OPS');
 // A role that another team does is named instead of looking like a missing signature.
 function operatorCell(r,role){if(r.otherRoles?.[role])return `<small class="pbb-other-role">Done by ${esc(r.otherRoles[role])}</small>`;if(r.operators?.[role])return esc(r.operators[role]);const p=r.pendingOperators?.[role];return p?`${esc(p.name)}<small class="pbb-unsigned"> — ${p.ready?'Ready, not signed':'Not signed'}</small>`:'—';}
 function countable(d){
  const today=ptToday(d),i=d.daily.findIndex(r=>r.date===today);if(i<0)return {...d,todayNotStarted:0};let todayNotStarted=0;
  const day={...d.daily[i]},byScope=d.byScope.map(row=>({...row})),n=v=>Number(v)||0;
  // Roles shared with LAX/OPS: day totals come from whole flights (flightScopes), the account rows from their own roles.
  const totals=d.flightScopes?.map(row=>({...row}))||byScope;
  for(const row of new Set([...totals,...byScope])){const counts=totals.includes(row);const t=row.days?.[i]||[];[['Arrivals',0],['Departures',4]].forEach(([leg,o])=>{const [e=0,c=0,sp=0,dr=0]=t.slice(o,o+4),wait=Math.max(0,n(e)-n(c)-n(sp)-n(dr));if(!wait)return;if(counts)todayNotStarted+=wait;
   row.expectedFlights=Math.max(0,n(row.expectedFlights)-wait);
   if(counts)for(const key of ['expected'+leg,'expectedFlights'])day[key]=Math.max(0,n(day[key])-wait);});}
  return {...d,daily:d.daily.map((r,j)=>j===i?day:r),byScope,todayNotStarted};
 }
 // Account flight editor (PBB dashboard / QA): add, edit and delete one leg (Arrival = inbound, Departure = outbound) of this
 // station/account's Flight Configuration. Saves through /has-pbb-api/dashboard/config, the same rules as the Config page.
 async function editFlights(station,account,type){
  const leg=type==='arrival'?'inbound':'outbound',other=leg==='inbound'?'outbound':'inbound',label=type==='arrival'?'Arrival':'Departure',scope='station='+encodeURIComponent(station)+'&account='+encodeURIComponent(account);
  let data;try{data=await apiJson('/has-pbb-api/dashboard/config?'+scope);}catch(e){$('has-status').textContent=e.message;return;}
  const DAYS=['M','T','W','TH','F','SA','SU'],pairs=data.pairs.filter(p=>p.station===station&&p.account===account);
  const rows=pairs.filter(p=>p[leg]?.flightNo).map(p=>({id:p.id,flightNo:p[leg].flightNo,time:p[leg].time||'',aircraftType:p[leg].aircraftType||'',days:[...(p[leg].days||[])],orig:p[leg]}));
  const dialog=document.createElement('dialog');dialog.className='pbb-flight-dialog';document.body.append(dialog);
  const row=(r,i)=>`<div class="pbb-flight-row" data-i="${i}"><input aria-label="Flight number" placeholder="${esc(account)}123" value="${esc(r.flightNo)}" data-k="flightNo"><input type="time" aria-label="Time" value="${esc(r.time)}" data-k="time"><input aria-label="Aircraft type" placeholder="B777-300ER" value="${esc(r.aircraftType)}" data-k="aircraftType" list="pbb-aircraft-types"><span class="pbb-flight-days">${DAYS.map((x,k)=>`<button type="button" data-day="${k+1}" class="${r.days.includes(k+1)?'is-on':''}" aria-pressed="${r.days.includes(k+1)}">${x}</button>`).join('')}</span><button type="button" class="pbb-flight-delete" data-delete="${i}" aria-label="Delete ${esc(r.flightNo||'flight')}">Delete</button></div>`;
  const draw=()=>{dialog.innerHTML=`<form><h2>${esc(station+' / '+account)} · ${label} flights</h2><p class="pbb-flight-hint">Time is local ${label==='Arrival'?'STA':'STD'}. Changes update Flight Schedule and PBB coverage.</p><div class="pbb-flight-head"><span>Flight</span><span>Time</span><span>Aircraft type</span><span>Days</span><span></span></div>${rows.map(row).join('')||`<p class="pbb-flight-hint">No ${label.toLowerCase()} flights.</p>`}<datalist id="pbb-aircraft-types">${(data.aircraftTypes||[]).flatMap(g=>typeof g==='string'?[g]:g.types||[]).map(t=>`<option value="${esc(t)}">`).join('')}</datalist><button type="button" class="pbb-flight-add">+ Add ${label.toLowerCase()} flight</button><p class="pbb-flight-error" role="alert"></p><div class="pbb-flight-actions"><button type="button" class="pbb-flight-cancel">Cancel</button><button type="submit">Save</button></div></form>`;};
  const sync=()=>dialog.querySelectorAll('.pbb-flight-row').forEach(el=>{const r=rows[el.dataset.i];el.querySelectorAll('input').forEach(input=>r[input.dataset.k]=input.value.trim());});
  dialog.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
   if(t.dataset.day){const r=rows[t.closest('.pbb-flight-row').dataset.i],n=Number(t.dataset.day);r.days=r.days.includes(n)?r.days.filter(x=>x!==n):[...r.days,n];t.classList.toggle('is-on',r.days.includes(n));t.setAttribute('aria-pressed',r.days.includes(n));}
   else if(t.dataset.delete!==undefined){sync();rows.splice(Number(t.dataset.delete),1);draw();}
   else if(t.classList.contains('pbb-flight-add')){sync();rows.push({id:null,flightNo:'',time:'',aircraftType:'',days:[1,2,3,4,5,6,7]});draw();[...dialog.querySelectorAll('.pbb-flight-row input')].at(-3)?.focus();}
   else if(t.classList.contains('pbb-flight-cancel'))dialog.close();});
  dialog.addEventListener('submit',async e=>{e.preventDefault();sync();const error=dialog.querySelector('.pbb-flight-error');
   for(const r of rows){r.flightNo=r.flightNo.replace(/\s+/g,'').toUpperCase();if(!r.flightNo||!r.time||!r.days.length){error.textContent='Each flight needs a flight number, a time and at least one day.';return;}}
   // Rebuild this account's pairs: the other leg of every pair is kept as saved; a pair left with no flights is removed.
   const empty={flightNo:'',days:[]},kept=new Map(rows.filter(r=>r.id).map(r=>[r.id,r])),days=r=>[...r.days].sort((a,b)=>a-b);
   const legOf=r=>r.orig&&r.orig.time===r.time?{flightNo:r.flightNo,days:days(r),aircraftType:r.aircraftType,standardTime:r.orig.standardTime,daylightTime:r.orig.daylightTime}:{flightNo:r.flightNo,days:days(r),aircraftType:r.aircraftType,time:r.time};
   const saved=x=>x?.flightNo?{flightNo:x.flightNo,days:x.days,aircraftType:x.aircraftType||'',standardTime:x.standardTime,daylightTime:x.daylightTime}:empty;
   const next=pairs.map(p=>{const r=kept.get(p.id);return {id:p.id,station,account,[leg]:p[leg]?.flightNo&&r?legOf(r):empty,[other]:saved(p[other])};}).filter(p=>p.inbound.flightNo||p.outbound.flightNo);
   for(const r of rows.filter(r=>!r.id))next.push({station,account,[leg]:legOf(r),[other]:empty});
   const save=dialog.querySelector('[type=submit]');save.disabled=true;error.textContent='';
   try{await apiJson('/has-pbb-api/dashboard/config?'+scope,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:data.revision,pairs:next})});dialog.close();try{localStorage.setItem('has-pbb-schedule-revision',String(Date.now()));}catch{}await load();$('has-status').textContent=label+' flights saved.';}
   catch(err){error.textContent=err.message;save.disabled=false;}});
  dialog.addEventListener('close',()=>dialog.remove());
  draw();dialog.showModal();
 }
 // Ring of one account, station or flight: blue completed, orange Spotter only, green Driver only, red inner arc untimely.
 function coverageRing(row,key){
  const rate=row.expectedFlights?Math.min(100,Math.round(row.coveredFlights/row.expectedFlights*100)):null;
  // After the blue completed arc: orange = Spotter part only, green = Driver part only (scheduled flights, checklist not complete).
  const share=n=>row.expectedFlights&&n?Math.max(1,Math.round(n/row.expectedFlights*100)):0,base=rate||0;
  const spotter=Math.min(100-base,share(row.spotterPartialFlights)),driver=Math.min(100-base-spotter,share(row.driverPartialFlights));
  const flights=n=>n+' flight'+(n===1?'':'s');
  // Untimely (red): completed or Spotter-signed more than 3 h after or before STA / STD; it takes its place between blue (on time) and amber.
  const lateN=(row.untimelyCovered||0)+(row.untimelySpotter||0),onTime=row.expectedFlights?Math.max(0,Math.round((row.coveredFlights-(row.untimelyCovered||0))/row.expectedFlights*100)):0,lateEnd=lateN?Math.min(Math.max(base+spotter,onTime+1),onTime+share(lateN)):onTime;
  const label=rate===null?'No scheduled flights':rate+'% covered'+(lateN?' · '+flights(lateN)+' untimely':'')+(row.spotterPartialFlights?' · '+flights(row.spotterPartialFlights)+' Spotter only':'')+(row.driverPartialFlights?' · '+flights(row.driverPartialFlights)+' Driver only':'');
  const arc=(color,end)=>'<circle cx="80" cy="80" r="58" fill="none" stroke="'+color+'" stroke-width="13" pathLength="100" data-charge-arc="'+end+'" stroke-dasharray="'+end+' 100" transform="rotate(-90 80 80)"/>';
  const partialKind=row.coveredFlights?'':row.spotterPartialFlights?'spotter':row.driverPartialFlights?'driver':'';
  return {label,partialKind,svg:'<svg class="has-progress-ring" data-charge-percent="'+(rate===null?'':rate)+'" data-charge-key="'+esc(key)+'" viewBox="0 0 160 160" role="img" aria-label="'+esc(label)+'">'+segOpen(80,58,13,20)+'<circle cx="80" cy="80" r="58" fill="none" stroke="#dbe8f5" stroke-width="13"/>'+(driver?arc('#2fb67c',base+spotter+driver):'')+(spotter?arc('#f5a524',base+spotter):'')+(base?'<circle cx="80" cy="80" r="58" fill="none" stroke="#258be8" stroke-width="13" pathLength="100" data-charge-arc="'+base+'" stroke-dasharray="'+base+' 100" transform="rotate(-90 80 80)"/>':'')+'</g>'+lateRing(share(lateN))+'<text x="80" y="89" text-anchor="middle" font-size="30" font-weight="700" fill="#205f9e">'+(rate===null?'—':rate+'%')+'</text></svg>'};
 }
 function qaOverview(d){
  const station=d.station!=='ALL',account=d.account!=='ALL';
  const title=account?d.station+' / '+d.account:station?d.station+' accounts':'Company PBB coverage by station';
  const groups=new Map();
  for(const row of d.byScope){
   const key=station?row.account:row.station;
   const group=groups.get(key)||{expectedFlights:0,coveredFlights:0,spotterPartialFlights:0,driverPartialFlights:0,untimelyCovered:0,untimelySpotter:0};
   for(const metric of Object.keys(group))group[metric]+=row[metric]||0;
   groups.set(key,group);
  }
  // LAX first, then stations with scheduled flights, then those without; alphabetical within each.
  const cards=[...groups].sort(([a,x],[b,y])=>Number(b==='LAX')-Number(a==='LAX')||Number(y.expectedFlights>0)-Number(x.expectedFlights>0)||opsLast(a,b)||a.localeCompare(b)).map(([key,row])=>{
   const {label,partialKind,svg}=coverageRing(row,title+'/'+key);
   return '<button type="button" class="has-qa-scope'+(station&&key==='OPS'?' is-ops':'')+'" data-qa-scope="'+esc(key)+'" data-covered="'+Boolean(row.coveredFlights)+'" data-partial="'+partialKind+'" title="'+esc(key+' · '+label)+'"><strong>'+esc(key)+'</strong>'+svg+'</button>';
  }).join('');
  const stationOptions=[...$('dashboard-station').options].map(({value})=>
   `<option value="${esc(value)}" ${d.station===value?'selected':''}>${value==='ALL'?'All stations':esc(value)}</option>`).join('');
  // Back button and Station picker sit in the date form row (right side), not inside this panel.
  const canUp=key=>$('dashboard-'+key).options[0]?.value==='ALL';
  const picker=station&&canUp('station')?`<label class="coverage-station-picker"><select data-qa-station aria-label="Station">${stationOptions}</select></label>`:'';
  // Station picker sits at the top right of the accounts panel; the account view keeps it beside the back button in the date card.
  const up=account&&canUp('account')?'All accounts in '+d.station:!account&&station&&canUp('station')?'All stations':'';
  scopeNav.innerHTML=(up?`<button type="button" data-qa-back>← ${esc(up)}</button>`:'')+(account?picker:'');
  scopeNav.hidden=!scopeNav.innerHTML;
  const legend=account?'':'<div class="coverage-legend"><span><i class="is-done"></i>Completed</span><span><i class="is-untimely"></i>Untimely</span><span><i class="is-partial"></i>Spotter only</span><span><i class="is-driver"></i>Driver only</span></div>';
  // Account view: this panel holds Checklist details (moved in by load()); the driver list goes to the bottom panel.
  return account?'<section class="has-panel has-qa-overview has-checklist-details"><h2>Checklist details</h2></section>':`<section class="has-panel has-qa-overview"><div class="coverage-panel-head"><h2>${esc(title)}</h2>${d.station==='LAX'&&d.canManageOpsDuty?'<button type="button" class="ops-duty-open" data-ops-duties>OPS duties</button>':''}${picker}</div>${legend}<div class="has-chart-grid has-qa-grid">${cards||'<p>No PBB scopes available.</p>'}</div></section>`;
 }
 const daysLeft=(expiry,today)=>Math.round((Date.parse(expiry+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/864e5);
 // Account view: employees of this account with a PBB license that has not expired (Pacific time), soonest expiry first.
 function driverList(d){
  const info=d.drivers;if(!info||!info.list)return '';
  // Expire Soon: same rule as the PBB config page — expiry within 3 months of today (pbbQualificationStatus 'warning').
  const soonCutoff=(()=>{const [y,m,dd]=info.today.split('-').map(Number),last=new Date(Date.UTC(y,m+2,0)).getUTCDate();return new Date(Date.UTC(y,m+2,Math.min(dd,last))).toISOString().slice(0,10);})();
  const lic=l=>{if(l.training)return '<span class="coverage-license">'+esc(PBB_TRAINING_LABEL)+'</span>';const left=daysLeft(l.expiry,info.today),soon=l.expiry>=info.today&&l.expiry<soonCutoff;return '<span class="coverage-license'+(soon?' is-soon':'')+'">'+(l.terminal?'<b>'+esc(l.terminal)+'</b> ':'')+esc(l.expiry)+' <small>('+(left===0?'expires today':left+' day'+(left===1?'':'s')+' left')+')</small>'+(soon?'<span class="pbb-expire-soon-badge"><span aria-hidden="true">!</span>Expire Soon</span>':'')+'</span>';};
  return '<section class="has-panel coverage-driver-list" aria-label="Valid PBB drivers"><h2>Valid PBB drivers</h2>'+(info.list.length?'<div class="has-table-wrap"><table><thead><tr><th>#</th><th>Employee</th><th>Title</th><th>Account</th><th>Valid PBB license · Expiry</th><th aria-label="Actions"></th></tr></thead><tbody>'+info.list.map((p,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(p.name||'—')+'</td><td>'+esc(p.position||'—')+'</td><td>'+esc(p.station+' / '+p.account)+'</td><td>'+p.licenses.map(l=>({...l,training:pbbTrainingStation(p.station)&&l.expiry===PBB_TRAINING_EXPIRY})).map(lic).join('')+'</td><td><button type="button" data-edit-pbb="'+esc(p.id)+'" aria-label="Edit PBB settings for '+esc(p.name)+'">Edit</button></td></tr>').join('')+'</tbody></table></div>':'<p class="has-empty-checklists">No employees in this account have a valid PBB license.</p>')+'</section>';
 }
 const SUBMIT_LATE_MINUTES=180,SUBMIT_EARLY_MINUTES=180;// Untimely = signed more than 3 h after, or more than 3 h before, STA / STD.
let lateGradN=0;const lateArc=(cx,r,w,v)=>v>0?`<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="#d5dde7" style="stroke-width:${w}px"/><circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="#e5484d" style="stroke-width:${w}px" stroke-linecap="round" pathLength="100" data-charge-arc="${Math.min(100,v)}" stroke-dasharray="${Math.min(100,v)} 100" transform="rotate(-90 ${cx} ${cx})"/>`:'';const lateRing=v=>lateArc(80,45,5.5,v);const segOpen=(cx,r,w,n)=>{n=Math.max(8,Math.min(24,n||24));const id='pbb-seg-m'+(++lateGradN),seg=100/n,gap=Math.max(.9,seg*.16),L=2*Math.PI*r/100;return `<defs><mask id="${id}" maskUnits="userSpaceOnUse"><circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="#fff" stroke-width="${w+2}" stroke-dasharray="${((seg-gap)*L).toFixed(3)} ${(gap*L).toFixed(3)}" stroke-dashoffset="${(-gap/2*L).toFixed(3)}" transform="rotate(-90 ${cx} ${cx})"/></mask></defs><g mask="url(#${id})">`;};
const untimelyDelay=m=>Number.isFinite(m)&&(m>SUBMIT_LATE_MINUTES||m<-SUBMIT_EARLY_MINUTES);
// A checklist is Untimely when it, or either operator's own signature, was signed outside the window.
const recordUntimely=r=>[r.submitTiming,r.signTiming?.driver,r.spotterSubmittedAt?r.signTiming?.spotter:null].some(t=>t&&untimelyDelay(Number(t.delayMinutes)));function lateSubmitted(r,html,timing){const t=timing===undefined?r.submitTiming:timing;// Tow Off / Tow In are never flagged late or early.
if(/^tow-/.test(r.movement||r.type||''))return html;if(!t||!Number.isFinite(t.delayMinutes))return html;const late=t.delayMinutes>SUBMIT_LATE_MINUTES,early=t.delayMinutes<-SUBMIT_EARLY_MINUTES;if(!late&&!early)return html;const gap=Math.abs(t.delayMinutes),h=Math.floor(gap/60),m=gap%60;return '<span class="'+(late?'has-submitted-late':'has-submitted-early')+'" style="color:#d92d20;font-weight:600" title="'+esc('Scheduled '+t.scheduledTime+' · submitted '+(h?h+'h ':'')+m+'m '+(late?'after':'before')+' the scheduled time')+'">'+html+'</span>';}
function signTime(r,role){const at=r.signedAt?.[role]||(role==='spotter'?r.spotterSubmittedAt:null);if(!at)return '—';return lateSubmitted(r,submittedTime(at,true),r.signTiming?r.signTiming[role]||null:undefined);}
function submittedTime(value,timeOnly){const date=new Date(value);if(Number.isNaN(date.getTime()))return esc(value);const part=options=>Object.fromEntries(new Intl.DateTimeFormat('en-US',options).formatToParts(date).map(item=>[item.type,item.value])),d=part({year:'numeric',month:'2-digit',day:'2-digit'}),t=part({hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZoneName:'short'});/* Shown in the viewer's local time; the UTC value stays in the tooltip. */return '<time class="has-submitted-time" datetime="'+esc(value)+'" title="'+esc(d.year+'-'+d.month+'-'+d.day+' · '+date.toISOString())+'">'+(timeOnly?'':'<span>'+d.year+'-'+d.month+'-'+d.day+'</span>')+'<span>'+t.hour+':'+t.minute+':'+t.second+' '+esc(t.timeZoneName||'')+'</span></time>';}
 const headings='<th>Expected flights</th><th>Submitted flights</th><th>Submitted checklists</th><th>In progress</th>';
 const cells=r=>`<td>${r.expectedFlights}</td><td>${r.submittedFlights}</td><td>${r.submittedChecklists}</td><td>${r.pending}</td>`;
 const dailyHeadings='<th>Expected arrivals</th><th>Submitted arrivals</th><th>Expected departures</th><th>Submitted departures</th><th>Submitted checklists</th><th>In progress</th>';
 const dailyCells=r=>`<td>${r.expectedArrivals??'—'}</td><td>${r.submittedArrivals??'—'}</td><td>${r.expectedDepartures??'—'}</td><td>${r.submittedDepartures??'—'}</td><td>${r.submittedChecklists}</td><td>${r.pending}</td>`;
 const legName={Arrivals:'Arrival',Departures:'Departure'};
 // One card per leg: Account × Date matrix for the whole month of the start date (rows = accounts, grouped by station when all stations are shown).
 // Cell: blue square = every scheduled flight that day completed, orange square = some flights have only the Spotter part, dash = not covered.
 // Days outside the selected dates or after today show no mark and are not counted. Headline = completed account-days / scheduled account-days.
 function legChart(d,leg){
  // Company view: one stacked bar per station. Station view (one station, all accounts): matrix. Account view: the month calendar.
  if(d.station==='ALL')return legBars(d,leg);
  if(d.account!=='ALL')return legCalendar(d,leg);
  const noun=leg.toLowerCase(),key=`${leg}-${esc(d.station)}-${esc(d.account)}`,offset=leg==='Arrivals'?0:4,flights=n=>n+' flight'+(n===1?'':'s');
  const today=d.drivers?.today||new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10),index=new Map(d.daily.map((r,i)=>[r.date,i]));
  const [year,month]=d.start.split('-').map(Number),dates=Array.from({length:new Date(Date.UTC(year,month,0)).getUTCDate()},(_,i)=>d.start.slice(0,8)+String(i+1).padStart(2,'0'));
  const allStations=d.station==='ALL';let scheduled=0,done=0,flightsDue=0,flightsDone=0;
  const rows=[...d.byScope].sort((a,b)=>Number(b.station==='LAX')-Number(a.station==='LAX')||a.station.localeCompare(b.station)||opsLast(a.account,b.account)||a.account.localeCompare(b.account)).map(row=>{
   let expected=0,covered=0;
   const cells=dates.map(date=>{const i=index.get(date);if(i===undefined||date>today)return '<td class="is-none"><i></i></td>';
    const [e=0,c=0,sp=0,dr=0]=(row.days?.[i]||[]).slice(offset,offset+4);
    // Rates count flights: today counts only its flights already started (completed, Spotter only or Driver only); the cell shows today as in progress.
    const status=!e?'none':c>=e?'done':date===today?'today':sp?'spotter':dr?'driver':'missing';
    if(e){const due=status==='today'?Math.min(e,c+sp+dr):e,ok=Math.min(e,c);if(status!=='today'){scheduled++;if(status==='done')done++;}expected+=due;covered+=ok;flightsDue+=due;flightsDone+=ok;}
    const label=!e?'No scheduled flights':(status==='today'?'Today, in progress · ':'')+c+' / '+flights(e)+' completed'+(sp?' · '+flights(sp)+' Spotter only':'')+(dr?' · '+flights(dr)+' Driver only':'');
    return `<td class="is-${status}" title="${esc(row.station+' / '+row.account+' · '+date+' · '+label)}"><i aria-label="${esc(label)}"></i></td>`;}).join('');
   return {row,expected,html:`<th scope="row"><button type="button" data-qa-scope="${esc(row.account)}" data-qa-station-scope="${esc(row.station)}" title="${esc(row.station+' / '+row.account)}">${esc(row.account)}</button></th>${cells}<td class="pbb-matrix-rate">${expected?(p=>`<span class="${p<50?'is-low':p<80?'is-mid':'is-high'}">${p}%</span>`)(Math.round(covered/expected*100)):'—'}</td>`};});
  // A flight shared with LAX/OPS is in two rows; the rates in the header count it once, as a whole flight.
  if(d.flightScopes){flightsDue=flightsDone=0;for(const row of d.flightScopes)(row.days||[]).forEach((day,i)=>{const date=d.daily[i]?.date||'',[e=0,c=0,sp=0,dr=0]=day.slice(offset,offset+4);if(!dates.includes(date)||date>today)return;flightsDue+=date===today?Math.min(e,c+sp+dr):e;flightsDone+=Math.min(e,c);});}
  let last='';
  const body=rows.filter(r=>r.expected||!allStations).map(r=>{const head=allStations&&r.row.station!==last?`<tr class="pbb-matrix-station"><th scope="rowgroup" colspan="${dates.length+2}">${esc(r.row.station)}</th></tr>`:'';last=r.row.station;return head+`<tr>${r.html}</tr>`;}).join('');
  const rate=flightsDue?Math.round(flightsDone/flightsDue*1000)/10:null,incomplete=rate===null?null:Math.round((100-rate)*10)/10,fmt=v=>v===null?'—':v.toFixed(1)+'%';
  const charge=(v,k)=>v===null?'':`data-charge-number="${v}" data-charge-digits="1" data-charge-suffix="%" data-charge-key="${k}-${key}"`;
  const head=dates.map(date=>{const day=new Date(date+'T12:00:00Z'),dim=!index.has(date)||date>today;return `<th scope="col" class="${[5].includes(day.getUTCDay())?'is-week-start ':''}${dim?'is-dim':''}"><small>${'SMTWTFS'[day.getUTCDay()]}</small>${day.getUTCDate()}</th>`;}).join('');
  // The daily account table starts folded; clicking the card header opens / closes it (remembered while the page stays open).
  const open=pbbMatrixOpen.has(leg);
  return `<section class="has-chart-card leg-card pbb-cal-card pbb-matrix-card leg-card--${noun}${open?'':' is-collapsed'}" data-matrix-leg="${leg}"><header class="pbb-cal-head" role="button" tabindex="0" aria-expanded="${open}" title="Show / hide daily table"><span class="leg-card-icon" aria-hidden="true"></span><div class="pbb-cal-title"><h2>${legName[leg]}</h2><p>Monthly PBB coverage</p></div><div class="pbb-cal-incomplete pbb-cal-complete" title="${done} / ${scheduled} account-days fully completed"><span>Completion rate</span><strong ${charge(rate,'cal-rate')}>${fmt(rate)}</strong><small>${flightsDone} / ${flightsDue} flights</small></div><div class="pbb-cal-incomplete"><span>Incomplete rate</span><strong ${charge(incomplete,'cal-incomplete')}>${fmt(incomplete)}</strong><small>${Math.max(0,flightsDue-flightsDone)} / ${flightsDue} flights</small></div><span class="pbb-matrix-toggle" aria-hidden="true"></span></header>${body?`<div class="pbb-matrix-wrap"><table class="pbb-matrix"><thead><tr><th scope="col">Account</th>${head}<th scope="col">Rate</th></tr></thead><tbody>${body}</tbody></table></div>`:'<p class="has-empty-checklists">No scheduled flights.</p>'}<div class="pbb-cal-legend"><span><i class="is-done"></i>Completed</span><span><i class="is-spotter"></i>Spotter only</span><span><i class="is-driver"></i>Driver only</span><span><i class="is-missing"></i>Not covered</span></div></section>`;
 }
 // Company view: per station, a stacked bar of the leg's scheduled flights: blue = completed, orange = Spotter part only, green = Driver part only.
 function legBars(d,leg){
  const offset=leg==='Arrivals'?0:4,noun=leg.toLowerCase(),key=`${leg}-${esc(d.station)}-${esc(d.account)}`,stations=new Map();
  const today=ptToday(d);for(const row of d.byScope){const t=stations.get(row.station)||[0,0,0,0];(row.days||[]).forEach((day,j)=>{const date=d.daily[j]?.date||'',[e=0,c=0,sp=0,dr=0]=day.slice(offset,offset+4);if(date>today)return;
   // Today counts only its flights already started (completed, Spotter only or Driver only).
   t[0]+=date===today?Math.min(e,c+sp+dr):e;t[1]+=c;t[2]+=sp;t[3]+=dr;});stations.set(row.station,t);}
  let all=[0,0];
  // LAX first, then stations with scheduled flights, then those without; alphabetical within each.
  const rows=[...stations].sort(([a,x],[b,y])=>Number(b==='LAX')-Number(a==='LAX')||Number(y[0]>0)-Number(x[0]>0)||a.localeCompare(b)).map(([station,[e,c,sp,dr]])=>{all[0]+=e;all[1]+=c;
   const pct=n=>e?Math.min(100,n/e*100):0,done=pct(c),spot=Math.min(100-done,pct(sp)),driv=Math.min(100-done-spot,pct(dr)),rate=e?Math.round(done)+'%':'—';
   const label=`${station} · ${c} / ${e} flights completed · ${sp} Spotter only · ${dr} Driver only`;
   return `<li><button type="button" data-qa-scope="${esc(station)}" title="${esc(label)}"><span class="leg-bar-name">${esc(station)}</span><span class="leg-bar-rate" ${e?`data-charge-number="${Math.round(done)}" data-charge-suffix="%" data-charge-key="bar-${key}-${esc(station)}"`:''}>${rate}</span><span class="leg-bar-track" role="img" aria-label="${esc(label)}"><b class="is-done" style="width:${done}%"></b><b class="is-spotter" style="width:${spot}%"></b><b class="is-driver" style="width:${driv}%"></b></span></button></li>`;}).join('');
  const rate=all[0]?Math.round(all[1]/all[0]*1000)/10:null,incomplete=rate===null?null:Math.round((100-rate)*10)/10;
  return `<section class="has-chart-card leg-card pbb-cal-card pbb-bars-card leg-card--${noun}${pbbBarsOpen.has(leg)?'':' is-collapsed'}" data-bars-leg="${leg}"><header class="pbb-cal-head" role="button" tabindex="0" aria-expanded="${pbbBarsOpen.has(leg)}" title="Show / hide stations"><span class="leg-card-icon" aria-hidden="true"></span><div class="pbb-cal-title"><h2>${legName[leg]}</h2><p>PBB coverage by station</p></div><div class="pbb-cal-incomplete pbb-cal-complete"><span>Completion rate</span><strong ${rate===null?'':`data-charge-number="${rate}" data-charge-digits="1" data-charge-suffix="%" data-charge-key="bar-rate-${key}"`}>${rate===null?'—':rate.toFixed(1)+'%'}</strong><small>${all[1]} / ${all[0]} flights</small></div><div class="pbb-cal-incomplete"><span>Incomplete rate</span><strong ${incomplete===null?'':`data-charge-number="${incomplete}" data-charge-digits="1" data-charge-suffix="%" data-charge-key="bar-incomplete-${key}"`}>${incomplete===null?'—':incomplete.toFixed(1)+'%'}</strong><small>${Math.max(0,all[0]-all[1])} / ${all[0]} flights</small></div><span class="pbb-matrix-toggle pbb-bars-toggle" aria-hidden="true"></span></header>${rows?`<ul class="leg-bars">${rows}</ul>`:'<p class="has-empty-checklists">No scheduled flights.</p>'}<div class="coverage-legend leg-bars-legend"><span><i class="is-done"></i>Completed</span><span><i class="is-partial"></i>Spotter only</span><span><i class="is-driver"></i>Driver only</span></div></section>`;
 }
 // Flights of one direction on a date (weekly schedule plus the ones added for it), and the mark of a cancelled one.
 const legType=leg=>leg==='Arrivals'?'arrival':'departure',{offMark}=pbbDayFlights,flightsOn=(d,date,leg)=>pbbDayFlights.flightsOn(d,date,legType(leg));
 function legCalendar(d,leg){
  const num=v=>Number(v)||0,noun=leg.toLowerCase(),key=`${leg}-${esc(d.station)}-${esc(d.account)}`,flights=n=>n+' flight'+(n===1?'':'s');
  // Always the whole month of the start date. Days outside the selected range or after today show the date only and are not counted.
  const today=d.drivers?.today||new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10),byDate=new Map(d.daily.map(r=>[r.date,r]));
  const [year,month]=d.start.split('-').map(Number),monthDays=new Date(Date.UTC(year,month,0)).getUTCDate();
  // Late (red): flights whose completed checklist was submitted more than SUBMIT_LATE_MINUTES after the scheduled time.
  const lateFlights=new Map();for(const r of d.records||[]){if(r.outsideDuty)continue;const legOf=({arrival:'Arrivals','tow-off':'Arrivals',departure:'Departures','tow-in':'Departures'})[r.movement||r.type]||'Arrivals';
   if(legOf!==leg||/^tow-/.test(r.movement||r.type||'')||!(r.completedAt||r.spotterSubmittedAt)||!recordUntimely(r))continue;const kind=r.completedAt?'done':'spotter',k=r.date+'|'+kind;if(!lateFlights.has(k))lateFlights.set(k,new Set());lateFlights.get(k).add(String(r.flightNo||r.id));}
  const days=Array.from({length:monthDays},(_,i)=>{const date=d.start.slice(0,8)+String(i+1).padStart(2,'0'),r=byDate.get(date);
   if(!r||date>today)return {date,status:'none',label:!r?'Outside the selected dates':'Upcoming'};
   const expected=num(r['expected'+leg]),covered=Math.min(expected,num(r['covered'+leg])),spotterOnly=Math.max(0,Math.min(expected,num(r['spotter'+leg]))-covered),driverOnly=Math.max(0,Math.min(expected,num(r['driver'+leg]))-covered);
   // Today shows as in progress until every flight is completed.
   const status=!expected?'none':covered>=expected?'done':date===today?'today':spotterOnly?'spotter':'missing';
   const lateDone=Math.min(covered,lateFlights.get(date+'|done')?.size||0),lateSpotter=Math.min(spotterOnly,lateFlights.get(date+'|spotter')?.size||0),late=lateDone+lateSpotter;
   const label=!expected?'No scheduled flights':(status==='today'?'Today, in progress · ':'')+covered+' / '+flights(expected)+' completed'+(late?' ('+late+' untimely)':'')+(spotterOnly?' · '+flights(spotterOnly)+' Spotter only':'')+(driverOnly?' · '+flights(driverOnly)+' Driver only':'');
   return {date:r.date,status,label,expected,covered,late,lateDone,lateSpotter,spotterOnly,driverOnly};});
  const scheduled=days.filter(day=>day.status!=='none'&&day.status!=='today').length,done=days.filter(day=>day.status==='done').length;
  // Header rates count flights, the same way as the Arrival / Departure cards above: completed flights / scheduled flights through today,
  // where today counts only its flights already started (completed, Spotter only or Driver only). Incomplete rate = the rest.
  const due=day=>day.status==='none'?0:day.status==='today'?Math.min(day.expected,day.covered+day.spotterOnly+day.driverOnly):day.expected;
  const flightsDue=days.reduce((n,day)=>n+due(day),0),flightsDone=days.reduce((n,day)=>n+(day.status==='none'?0:day.covered),0),flightsOpen=Math.max(0,flightsDue-flightsDone);
  const rate=flightsDue?Math.round(flightsDone/flightsDue*1000)/10:null,incomplete=rate===null?null:Math.round((100-rate)*10)/10;
  const scheduledDays=scheduled,fmt=v=>v===null?'—':v.toFixed(1)+'%';
  const charge=(v,k)=>v===null?'':`data-charge-number="${v}" data-charge-digits="1" data-charge-suffix="%" data-charge-key="${k}-${key}"`;
  const lead=days.length?(new Date(days[0].date+'T12:00:00Z').getUTCDay()+2)%7:0,cells=[...Array(lead).fill('<span class="pbb-cal-day is-blank" aria-hidden="true"></span>')];
  // Each scheduled day shows a ring split by flight (blue completed, orange Spotter only, green Driver only, grey not done; dashed while today is in progress),
  // with completed / scheduled in the middle.
  const arc=(cls,from,len)=>len>0?`<circle class="${cls}" cx="22" cy="22" r="18" pathLength="100" stroke-dasharray="${len} ${100-len}" stroke-dashoffset="${-from}" transform="rotate(-90 22 22)"/>`:'';
  for(const day of days){let ring='';if(day.expected){const lt=(day.late||0)/day.expected*100,c=day.covered/day.expected*100,sp=day.spotterOnly/day.expected*100,dr=(day.driverOnly||0)/day.expected*100;
   ring=`<span class="pbb-cal-ring" role="img" aria-label="${esc(day.label)}"><svg viewBox="0 0 44 44" aria-hidden="true">${segOpen(22,18,4.6,day.expected<=3?12:day.expected*4)}<circle class="is-track" cx="22" cy="22" r="18" pathLength="100"/>${arc('is-done',0,c)}${arc('is-spotter',c,sp)}${arc('is-driver',c+sp,dr)}</g>${lateArc(22,13.4,2.1,lt)}</svg><span class="pbb-cal-count"><strong>${day.covered}</strong>/${day.expected}</span></span>`;}
   // Account view: any day with configured flights opens the flight box, also upcoming days and days with every flight taken out.
   const dayFlights=flightsOn(d,day.date,leg),pickable=dayFlights.length||day.expected||d.canMarkFlights,off=dayFlights.filter(f=>offMark(d,day.date,f)).length,added=dayFlights.filter(f=>f.extra&&!offMark(d,day.date,f)).length;
   cells.push(`<span class="pbb-cal-day is-${day.status}${pickable?' is-pickable':''}${calPick&&calPick.date===day.date&&calPick.leg===leg?' is-picked':''}" title="${esc(day.date+' · '+day.label+(off?' · '+flights(off)+' not operating':'')+(added?' · '+flights(added)+' added':''))}"${pickable?` role="button" tabindex="0" data-cal-day="${day.date}" data-cal-leg="${leg}"`:''}><b>${Number(day.date.slice(8))}</b>${off||added?`<em class="pbb-cal-off" aria-hidden="true">${[off?'−'+off:'',added?'+'+added:''].filter(Boolean).join(' ')}</em>`:''}${ring}</span>`);}
  while(cells.length%7)cells.push('<span class="pbb-cal-day is-blank" aria-hidden="true"></span>');
  const weekdays=['Fri','Sat','Sun','Mon','Tue','Wed','Thu'].map(w=>`<span>${w}</span>`).join('');
  return `<section class="has-chart-card leg-card pbb-cal-card leg-card--${noun}"><header class="pbb-cal-head"><span class="leg-card-icon" aria-hidden="true"></span><div class="pbb-cal-title"><h2>${legName[leg]}</h2><p>Monthly PBB coverage</p></div><div class="pbb-cal-incomplete pbb-cal-complete" title="${done} / ${scheduledDays} days fully completed"><span>Completion rate</span><strong ${charge(rate,'cal-rate')}>${fmt(rate)}</strong><small>${flightsDone} / ${flightsDue} flights</small></div><div class="pbb-cal-incomplete"><span>Incomplete rate</span><strong ${charge(incomplete,'cal-incomplete')}>${fmt(incomplete)}</strong><small>${flightsOpen} / ${flightsDue} flights</small></div></header><div class="pbb-cal" role="grid" aria-label="${legName[leg]} daily PBB coverage"><div class="pbb-cal-week">${weekdays}</div><div class="pbb-cal-grid">${cells.join('')}</div></div><div class="pbb-cal-legend pbb-cal-legend--bars"><span><i class="is-done"></i><b>Completed</b></span><span><i class="is-late"></i><b>Untimely</b></span><span><i class="is-spotter"></i><b>Spotter Only</b></span><span><i class="is-driver"></i><b>Driver Only</b></span><span><i class="is-notdone"></i><b>Not done</b></span><span><i class="is-today"></i><b>In progress</b></span></div></section>`;
 }
 // Account view: completion of each scheduled flight over the selected dates (through today; today only once the flight has started).
 // Bar = blue completed, orange Spotter only, green Driver only, grey not done. Days not done are not listed.
 function flightCompletion(d){
  if(!Array.isArray(d.accountFlights)||d.account==='ALL'||!d.accountFlights.length&&!d.extraFlights?.length)return '';
  const today=ptToday(d),dates=d.daily.map(r=>r.date).filter(date=>date<=today),byKey=new Map();
  for(const r of d.records||[]){if(r.outsideDuty)continue;const move=r.movement||r.type||'arrival';if(move!=='arrival'&&move!=='departure')continue;const key=r.date+'|'+move+'|'+r.flightNo,s=byKey.get(key)||{done:false,spotter:false,driver:false,lateDone:false,lateSpotter:false};
   if(recordUntimely(r)){if(r.completedAt)s.lateDone=true;else if(r.spotterSubmittedAt)s.lateSpotter=true;}
   if(r.completedAt)s.done=true;if(r.spotterSubmittedAt)s.spotter=true;if(r.driverSubmittedAt||r.signedAt?.driver)s.driver=true;byKey.set(key,s);}
  // A flight added for one date counts in its own number's bar; a number outside the weekly schedule gets a bar of its own.
  const extraOn=(f,date)=>(d.extraFlights||[]).some(x=>x.type===f.type&&x.flightNo===f.flightNo&&x.date===date),listed=[...d.accountFlights];
  for(const x of d.extraFlights||[])if(dates.includes(x.date)&&!listed.some(f=>f.type===x.type&&f.flightNo===x.flightNo))listed.push({type:x.type,flightNo:x.flightNo,time:x.time,days:[]});
  // LAX/OPS shows its flights as the same small ring cards as the accounts panel; the airline accounts keep the bars.
  const cards=d.station==='LAX'&&d.account==='OPS';
  const row=f=>{let e=0,c=0,sp=0,dr=0,lateC=0,lateS=0;for(const date of dates){const weekday=new Date(date+'T12:00:00Z').getUTCDay()||7;if(!(f.days||[]).includes(weekday)&&!extraOn(f,date)||offMark(d,date,f))continue;const s=byKey.get(date+'|'+f.type+'|'+f.flightNo);
    if(date===today&&!(s&&(s.done||s.spotter||s.driver)))continue;e++;if(!s)continue;if(s.done){c++;if(s.lateDone)lateC++;}else if(s.spotter){sp++;if(s.lateSpotter)lateS++;}else if(s.driver)dr++;}
   if(cards){const ring=coverageRing({expectedFlights:e,coveredFlights:c,spotterPartialFlights:sp,driverPartialFlights:dr,untimelyCovered:lateC,untimelySpotter:lateS},'flight/'+f.type+'/'+f.flightNo),tip=f.flightNo+(f.time?' '+f.time:'')+' · '+(e?`${c} / ${e} completed · `:'')+ring.label;
    return `<div class="has-qa-scope is-flight" data-covered="${c>0}" data-partial="${ring.partialKind}" title="${esc(tip)}"><strong>${esc(f.flightNo)}</strong>${ring.svg}</div>`;}
   const pct=n=>e?n/e*100:0,rate=e?Math.round(pct(c))+'%':'—',label=`${f.flightNo} · ${c} / ${e} completed`+(sp?` · ${sp} Spotter only`:'')+(dr?` · ${dr} Driver only`:'')+(e-c-sp-dr?` · ${e-c-sp-dr} not done`:'');
   return `<li title="${esc(label)}"><span class="leg-bar-name">${esc(f.flightNo)}${f.time?`<small>${esc(f.time)}</small>`:''}</span><span class="leg-bar-rate">${rate}</span><span class="leg-bar-track" role="img" aria-label="${esc(label)}"><b class="is-done" style="width:${pct(c)}%"></b><b class="is-spotter" style="width:${pct(sp)}%"></b><b class="is-driver" style="width:${pct(dr)}%"></b></span><span class="flight-done-counts"><span>${c} / ${e} completed</span>${sp?`<span class="is-spotter">${sp} Spotter only</span>`:''}${dr?`<span class="is-driver">${dr} Driver only</span>`:''}${e-c-sp-dr?`<span class="is-notdone">${e-c-sp-dr} not done</span>`:''}</span></li>`;};
  const col=(type,name)=>{const rows=listed.filter(f=>f.type===type).sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')||a.flightNo.localeCompare(b.flightNo));
   return `<section class="has-chart-card flight-done-card leg-card--${type==='arrival'?'arrivals':'departures'}"><h2>${name}</h2>${rows.length&&cards?`<div class="has-qa-grid flight-done-rings">${rows.map(row).join('')}</div>`:rows.length?`<ul class="leg-bars flight-done-bars">${rows.map(row).join('')}</ul>`:`<p class="has-empty-checklists">${(d.opsFlights||[]).some(f=>f.type===type)?'Done by LAX/OPS.':`No ${type} flights configured.`}</p>`}</section>`;};
  return `<section class="flight-done"><header class="flight-done-head"><h2>Flight completion</h2><div class="pbb-cal-legend pbb-cal-legend--bars"><span><i class="is-done"></i><b>Completed</b></span>${cards?'<span><i class="is-late"></i><b>Untimely</b></span>':''}<span><i class="is-spotter"></i><b>Spotter Only</b></span><span><i class="is-driver"></i><b>Driver Only</b></span><span><i class="is-notdone"></i><b>Not done</b></span></div></header><div class="flight-done-grid">${col('arrival','Arrivals')}${col('departure','Departures')}</div></section>`;
 }
 // Calendar day picked in the account view: Checklist details shows only that day and direction until it is clicked again.
 let calPick=null;
 const legOperations={Arrivals:['Arrival','Tow Off'],Departures:['Departure','Tow In']};
 function applyCalPick(){
  const results=$('dashboard-results'),table=results.querySelector('.has-checklist-details table');if(!table)return;
  if(calPick&&!results.querySelector(`[data-cal-day="${calPick.date}"][data-cal-leg="${calPick.leg}"]`))calPick=null;
  for(const cell of results.querySelectorAll('[data-cal-day]'))cell.classList.toggle('is-picked',!!calPick&&cell.dataset.calDay===calPick.date&&cell.dataset.calLeg===calPick.leg);
  let shown=0;for(const row of table.tBodies[0]?.rows||[]){const keep=!calPick||row.querySelector('[data-col=date]')?.textContent===calPick.date&&legOperations[calPick.leg].includes(row.querySelector('[data-col=op]')?.textContent);row.hidden=!keep;if(keep)shown++;}
  let note=results.querySelector('.pbb-cal-filter');const wrap=table.closest('.has-table-wrap');
  if(!calPick){note?.remove();return;}
  if(!note){note=document.createElement('p');note.className='pbb-cal-filter';wrap.before(note);}
  const day=new Date(calPick.date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
  note.innerHTML=`Showing <b>${esc(day)}</b> · ${calPick.leg==='Arrivals'?'Arrivals':'Departures'} · ${shown} checklist${shown===1?'':'s'} <button type="button" data-cal-clear>Show all dates</button>`;
 }
 function pickCalDay(cell){
  const d=dashboardData||{},date=cell.dataset.calDay,leg=cell.dataset.calLeg;
  if(flightsOn(d,date,leg).length||d.canMarkFlights){
   // Whoever can mark flights gets the day's checklists filtered at once behind the flight box; others use its View checklists button.
   if(d.canMarkFlights){calPick=date<=ptToday(d)&&flightsOn(d,date,leg).length&&d.daily.some(r=>r.date===date)?{date,leg}:null;applyCalPick();}
   return openDayFlights(date,leg);
  }
  const next={date:cell.dataset.calDay,leg:cell.dataset.calLeg};
  calPick=calPick&&calPick.date===next.date&&calPick.leg===next.leg?null:next;applyCalPick();
  if(calPick)$('dashboard-results').querySelector('.has-checklist-details')?.scrollIntoView({behavior:'smooth',block:'start'});
 }
 // Flight box of one calendar day (pbb-day-flights.js): cancel a flight or add one for this date. Without permission it is read-only with a View checklists button.
 function openDayFlights(date,leg){
  const d=dashboardData,type=legType(leg);
  const records=()=>(dashboardData.records||[]).filter(r=>r.date===date&&legOperations[leg].includes(({arrival:'Arrival',departure:'Departure','tow-off':'Tow Off','tow-in':'Tow In'})[r.movement||r.type||'arrival']));
  const state=f=>{const own=records().filter(r=>!r.outsideDuty&&r.flightNo===f.flightNo&&(r.movement||r.type||'arrival')===type);return own.some(r=>r.completedAt)?['done','Completed']:own.some(r=>r.spotterSubmittedAt)?['spotter','Spotter Only']:own.some(r=>r.driverSubmittedAt||r.signedAt?.driver)?['driver','Driver Only']:date>ptToday(d)?['upcoming','Upcoming']:['notdone','Not done'];};
  pbbDayFlights.open(d,date,{types:[type],state,onChange:()=>load(),
   onView:!d.canMarkFlights&&records().length?()=>{calPick={date,leg};applyCalPick();$('dashboard-results').querySelector('.has-checklist-details')?.scrollIntoView({behavior:'smooth',block:'start'});}:null,
   onClose:()=>$('dashboard-results').querySelector(`[data-cal-day="${date}"][data-cal-leg="${leg}"]`)?.focus({preventScroll:true})});
 }
 function charts(d,plotWidth=550,k=countable(d)){
  // Total Completion: scheduled flights (both legs) through today, split Completed / Not completed (every flight not completed), then inside Not completed: Spotter only, Driver only, and Not covered (nothing signed at all). Today's flights not started yet are left out (countable).
  const today=d.drivers?.today||new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);let e=0,c=0,sp=0,drv=0,none=0,late=0,lateDone=0;
  for(const r of k.daily){if(r.date>today)continue;for(const l of ['Arrivals','Departures']){const x=Number(r['expected'+l])||0,done=Math.min(x,Number(r['covered'+l])||0);const ld=Math.min(done,Number(r['untimelyCovered'+l])||0);lateDone+=ld;late+=ld+(Number(r['untimelySpotter'+l])||0);const s=Math.max(0,Math.min(x,Number(r['spotter'+l])||0)-done),dr=Math.max(0,Math.min(x,Number(r['driver'+l])||0)-done);e+=x;c+=done;sp+=s;drv+=dr;none+=Math.max(0,x-done-s-dr);}}
  const miss=Math.max(0,e-c),pct=n=>e?Math.round(n/e*1000)/10:0,percent=Math.round(pct(c)),seen=n=>n?Math.max(2,pct(n)):0,spArc=seen(sp),drArc=seen(drv);// tiny shares still get a visible 2% sliver on the ring
  // Shown period: up to today (or the range end when that is earlier).
  const last=d.end<today?d.end:today,md=v=>new Date(v+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}),period=last<d.start?'no days yet':d.start===last?md(last):md(d.start)+' – '+md(last);
  const part=(n,label,cls)=>`<li class="${cls}"><i></i><span>${label}</span><p><strong>${e?pct(n).toFixed(1)+'%':'—'}</strong><small>${n} flt</small></p></li>`;
  return `<div class="has-chart-grid">${legChart(d,'Arrivals',plotWidth)}${legChart(d,'Departures',plotWidth)}<section class="has-chart-card total-completion"><h2>Total Completion</h2><div class="completion-body"><svg class="has-progress-ring" data-charge-percent="${e?percent:''}" data-charge-key="coverage-${esc(d.station)}-${esc(d.account)}" viewBox="0 0 160 160" role="img" aria-label="${c} completed, ${miss} incomplete (${sp} Spotter only, ${drv} Driver only, ${none} not covered) of ${e} flights">${segOpen(80,58,13,24)}<circle cx="80" cy="80" r="58" fill="none" stroke="#dbe8f5" stroke-width="13"/><circle cx="80" cy="80" r="58" fill="none" stroke="#f5a524" stroke-width="13" pathLength="100" data-charge-arc="${spArc}" stroke-dasharray="${spArc} 100" transform="rotate(${-90+pct(c)*3.6} 80 80)"/>${drv?`<circle cx="80" cy="80" r="58" fill="none" stroke="#2fb67c" stroke-width="13" pathLength="100" data-charge-arc="${drArc}" stroke-dasharray="${drArc} 100" transform="rotate(${-90+(pct(c)+spArc)*3.6} 80 80)"/>`:''}<circle cx="80" cy="80" r="58" fill="none" stroke="#258be8" stroke-width="13" pathLength="100" data-charge-arc="${Math.round(pct(c))}" stroke-dasharray="${Math.round(pct(c))} 100" transform="rotate(-90 80 80)"/></g>${lateRing(late?Math.max(1,Math.round(pct(late))):0)}<text x="80" y="83" text-anchor="middle" font-size="30" font-weight="700" fill="#205f9e">${!e?'—':percent+'%'}</text><text x="80" y="105" text-anchor="middle" font-size="10" fill="#7c91a5">completed</text></svg><ul class="completion-legend">${part(c,'Completed','is-done')}${part(late,'Untimely','is-untimely is-sub')}${part(miss,'Incomplete','is-missing is-group')}${part(sp,'Spotter Only','is-spotter is-sub')}${part(drv,'Driver Only','is-driver is-sub')}${part(none,'Not Covered','is-none is-top')}</ul></div><p class="completion-range">${c} / ${e} flights completed · <b>${period}</b>${d.end>=today&&d.start<=today?`<small>Includes today's started flights${k.todayNotStarted?` · ${k.todayNotStarted} not started yet, not counted`:''}</small>`:''}</p></section></div>`;
 }
 function fitChart(d){
  chartObserver?.disconnect();const plots=[...$('dashboard-results').querySelectorAll('.has-chart-scroll[data-leg]')],widths=new Map();
  // Floor the real (sub-pixel) width so the chart never overflows by a fraction and shows a scrollbar.
  const resize=()=>{for(const plot of plots){const width=Math.floor(plot.getBoundingClientRect().width)-1;if(width===widths.get(plot))continue;widths.set(plot,width);const holder=document.createElement('div');holder.innerHTML=legChart(d,plot.dataset.leg,width);plot.replaceChildren(holder.querySelector('.has-bars'));}};
  resize();if(window.ResizeObserver){chartObserver=new ResizeObserver(resize);plots.forEach(plot=>chartObserver.observe(plot));}
 }
 async function load(initial=false){const version=++requestVersion;try{
  const query=new URLSearchParams();if(qa)query.set('qa','1');if(initial&&!qa){const link=new URLSearchParams(document.body.dataset.pbbScope||location.search);for(const key of ['station','account'])if(link.has(key))query.set(key,link.get(key));}if(!initial){query.set('station',$('dashboard-station').value);query.set('account',$('dashboard-account').value);query.set('start',$('dashboard-start').value);query.set('end',$('dashboard-end').value);}
  const d=await apiJson('/has-pbb-api/dashboard?'+query);if(version!==requestVersion)return;if(initial&&document.body.dataset.pbbScope&&!d.scopes.some(s=>s.station===d.station&&s.account===d.account)){delete document.body.dataset.pbbScope;return load(true);}$('dashboard-panel').hidden=false;dashboardRecords=d.records;dashboardData=d;
  if(qa)$('qa-account-settings').hidden=!d.canManageAccounts;
  if(initial||qaLayout||d.opsTeam){let reset=false;for(const key of ['station','account']){const select=$('dashboard-'+key),previous=initial?d[key]:select.value;select.innerHTML=(qa||d.opsTeam&&key==='account'||qaLayout&&new Set(d.scopes.map(s=>s[key])).size>1?`<option value="ALL">All ${key==='station'?'stations':'accounts'}</option>`:'')+[...new Set(d.scopes.map(s=>s[key]))].sort().map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');if([...select.options].some(option=>option.value===previous))select.value=previous;else if(qaLayout&&select.options[0]?.value==='ALL'){select.value='ALL';reset=true;}}if(initial){$('dashboard-start').value=d.start;$('dashboard-end').value=d.end;}else if(reset){await load();return;}}
  $('dashboard-month').value=d.start.slice(0,7);$('dashboard-month-label').textContent=d.start+' – '+d.end;
  const k=countable(d),total=key=>k.daily.reduce((sum,r)=>sum+r[key],0),title=d.opsTeam?'LAX/OPS employee participation'+(d.account==='ALL'?' - All accounts':' - '+d.account):d.station==='ALL'&&d.account==='ALL'?'Overall statistics':`${d.station==='ALL'?'All stations':d.station} / ${d.account==='ALL'?'All accounts':d.account}`;
  const multiScope=new Set(d.records.map(r=>r.station+'/'+r.account)).size>1;
  $('dashboard-results').innerHTML=`<section class="has-panel"><h2>${esc(title)}</h2><div class="has-totals"><div><strong>${total('expectedArrivals')}</strong>Arrival Flights</div><div><strong>${total('expectedDepartures')}</strong>Departure Flights</div></div><small>Expected movements include Arrival and Departure, plus Tow Off and Tow In when a tow checklist is started for that day. Each movement counts once after a bridge checklist has both signatures. Additional bridge checklists count separately. Coverage includes scheduled movements only. Today counts only flights already started.</small>${charts(d)}<h3>Daily submissions</h3><div class="has-table-wrap"><table><thead><tr><th>Date</th>${dailyHeadings}</tr></thead><tbody>${d.daily.map(r=>`<tr><td>${r.date}</td>${dailyCells(r)}</tr>`).join('')}</tbody></table></div></section><section class="has-panel"><h2>By station and account</h2><div class="has-table-wrap"><table><thead><tr><th>Station</th><th>Account</th><th>Arrivals / week</th><th>Departures / week</th>${headings}</tr></thead><tbody>${d.byScope.map(r=>`<tr><td>${esc(r.station)}</td><td>${esc(r.account)}</td><td>${r.weeklyArrivals}</td><td>${r.weeklyDepartures}</td>${cells(r)}</tr>`).join('')}</tbody></table></div></section><section class="has-panel"><h2>Checklist details</h2><div class="has-table-wrap"><table><thead><tr>${multiScope?'<th>Station / Account</th>':''}<th>Date</th><th>Flight / Gate</th><th>Operation</th><th>Bridge</th><th>Driver</th><th>Driver time</th><th>Spotter</th><th>Spotter time</th><th>PDF</th></tr></thead><tbody>${d.records.map(r=>`<tr>${multiScope?`<td>${esc(r.station)} / ${esc(r.account)}</td>`:''}<td data-col="date">${r.date}</td><td data-col="flight">${esc(r.flightNo)} / ${esc(r.gate)}${r.outsideDuty?'<small class="pbb-other-role">Not an OPS duty · not counted</small>':''}</td><td data-col="op">${({'tow-off':'Tow Off','tow-in':'Tow In',arrival:'Arrival',departure:'Departure'})[r.movement||r.type]||'Arrival'}</td><td>${r.bridge}</td><td>${operatorCell(r,'driver')}</td><td>${signTime(r,'driver')}</td><td>${operatorCell(r,'spotter')}</td><td>${signTime(r,'spotter')}</td><td>${r.pdfPart&&r.pdfAvailable!==false?`<button type="button" data-download-pdf="${esc(r.id)}">${{full:'Download',spotter:'Download Spotter',driver:'Download Driver'}[r.pdfPart]}</button>`:r.pdfPart?'Expired · 90 days':'—'}</td></tr>`).join('')}</tbody></table></div></section>`;
  const results=$('dashboard-results');
  const [overview,scopeTable,recordTable]=results.children;
  recordTable.classList.add('has-checklist-details');if(!d.records.length)recordTable.querySelector('.has-table-wrap').insertAdjacentHTML('beforebegin','<p class="has-empty-checklists">No checklists for this date range.</p>');const labels=[...(multiScope?['Station / Account']:[]),'Date','Flight / Gate','Operation','Bridge','Driver','Driver time','Spotter','Spotter time','PDF'];for(const row of recordTable.querySelectorAll('tbody tr'))[...row.cells].forEach((cell,index)=>cell.dataset.label=labels[index]);
  const chart=overview.querySelector('.has-chart-grid');
  const [arrivalChart,departureChart,gauge]=chart.children;
  const totals=overview.querySelector('.has-totals');
  const expected=total('expectedFlights'),covered=total('coveredFlights');
  // KPI row: Expected arrivals / departures with that leg's PBB coverage, then Checklists submitted.
  // Rings use the station-ring style: blue = completed, then orange = Spotter part only (scheduled, not complete).
  const legSum=(legs,f)=>legs.reduce((n,leg)=>n+k.daily.reduce((m,r)=>{const x=Number(r['expected'+leg])||0,done=Math.min(x,Number(r['covered'+leg])||0);return m+f(x,done,r,leg);},0),0);
  // KPI leg: ring (blue completed, orange Spotter only, red untimely) with the coverage % inside, and its counts.
  const legKpi=(legs,name)=>{
   const e=legSum(legs,x=>x),c=legSum(legs,(x,done)=>done),sp=legSum(legs,(x,done,r,leg)=>Math.max(0,Math.min(x,Number(r['spotter'+leg])||0)-done)),p=e?Math.round(c/e*1000)/10:null,k=legs.join('-')+'-'+esc(d.station)+'-'+esc(d.account);
   const rate=e?Math.min(100,Math.round(c/e*100)):0,spotter=Math.min(100-rate,e&&sp?Math.max(1,Math.round(sp/e*100)):0);
   // Untimely (red) inside the ring: completed or Spotter-signed more than 3 h after or before STA / STD.
   const lateC=legSum(legs,(x,done,r,leg)=>Math.min(done,Number(r['untimelyCovered'+leg])||0)),lateS=legSum(legs,(x,done,r,leg)=>Number(r['untimelySpotter'+leg])||0);
   const onTime=e?Math.max(0,Math.round((c-lateC)/e*100)):0,lateEnd=lateC+lateS?Math.min(rate+spotter,Math.max(onTime+1,Math.round((c-lateC+lateC+lateS)/e*100))):onTime;
   const svg=`<svg class="has-progress-ring coverage-leg-ring" data-charge-percent="${e?rate:''}" ${p===null?'':`data-charge-text="${p}" data-charge-digits="1"`} data-charge-key="kpi-ring-${k}" viewBox="0 0 160 160" role="img" aria-label="${esc(name+' '+(e?rate+'%':'—'))}">${segOpen(80,58,13,20)}<circle cx="80" cy="80" r="58" fill="none" stroke="#dbe8f5" stroke-width="13"/>${spotter?`<circle cx="80" cy="80" r="58" fill="none" stroke="#f5a524" stroke-width="13" pathLength="100" data-charge-arc="${rate+spotter}" stroke-dasharray="${rate+spotter} 100" transform="rotate(-90 80 80)"/>`:''}${rate?`<circle cx="80" cy="80" r="58" fill="none" stroke="#258be8" stroke-width="13" pathLength="100" data-charge-arc="${rate}" stroke-dasharray="${rate} 100" transform="rotate(-90 80 80)"/>`:''}</g>${lateRing(lateC+lateS&&e?Math.max(1,Math.round((lateC+lateS)/e*100)):0)}<text x="80" y="88" text-anchor="middle" font-size="25" font-weight="700" fill="#205f9e">${p===null?'—':p.toFixed(1)+'%'}</text></svg>`;
   return {svg,e,c,late:lateC+lateS,p};};
  // Account view: that account's Arrivals (STA) / Departures (STD) above the KPI cards, same rows as Flight Schedule.
  if(Array.isArray(d.accountFlights)&&d.account!=='ALL'){const DAYS=['M','T','W','TH','F','SA','SU'],FULL=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
   const card=f=>{const on=i=>(f.days||[]).includes(i+1);return `<article class="qa-flight-card" data-has-time="${Boolean(f.time)}"><time class="qa-flight-time">${esc(f.time||'—')}</time><div class="qa-flight-info"><span class="qa-flight-mini ${f.type}" aria-hidden="true"></span><strong>${esc(f.flightNo)}</strong></div><span class="qa-flight-airline"><span class="qa-flight-account">${esc(f.account)}</span></span><span class="qa-flight-type" title="${esc(f.aircraftType||'Aircraft type not configured')}">${esc(f.aircraftType||'—')}</span><div class="qa-flight-days" aria-label="Operating days">${DAYS.map((x,i)=>`<span class="${on(i)?'is-on':''}" title="${FULL[i]+(on(i)?' · Operates':' · No flight')}">${x}</span>`).join('')}</div></article>`;};
   const col=(type,name,head)=>{const moved=(d.opsFlights||[]).filter(f=>f.type===type).map(f=>f.flightNo),rows=d.accountFlights.filter(f=>f.type===type).sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')||a.flightNo.localeCompare(b.flightNo));return `<section class="qa-flight-column ${type}"><h2>${name}${d.canEditFlights?`<button type="button" class="pbb-flight-edit" data-flight-edit="${type}">Edit</button>`:''}</h2><div class="qa-flight-table-head" aria-hidden="true"><span>${head}</span><span>FLIGHT</span><span>AIRLINE</span><span>AIRCRAFT TYPE</span><span>DAYS</span></div>${rows.map(card).join('')||(moved.length?'':`<p class="qa-flight-empty">No ${type} flights configured.</p>`)}${moved.length?`<p class="pbb-ops-note">Done by LAX/OPS: ${esc(moved.join(', '))}</p>`:''}</section>`;};
   totals.insertAdjacentHTML('beforebegin',`<div class="qa-flight-columns pbb-account-flights">${col('arrival','Arrivals (STA)','TIME (STA)')}${col('departure','Departures (STD)','TIME (STD)')}</div>`);}
  overview.querySelectorAll('[data-flight-edit]').forEach(button=>button.onclick=()=>editFlights(d.station,d.account,button.dataset.flightEdit));
  // KPI cards (2026-12-19): Arrival and Departure (count, covered / untimely, coverage ring), Checklists Submitted, Untimely Rate.
  // Web: one card each, in a row (2 x 2 below 1500 px). Phone: Arrival and Departure share one card above the two small cards.
  {const arr=legKpi(['Arrivals'],'Arrival PBB coverage'),dep=legKpi(['Departures'],'Departure PBB coverage');
   const untimely=l=>({n:total('timedChecklists'+l),late:total('untimelyChecklists'+l)});
   const ua=untimely('Arrivals'),ud=untimely('Departures'),allN=ua.n+ud.n,allLate=ua.late+ud.late,allPct=allN?Math.round(allLate/allN*1000)/10:null;
   const sep='<i aria-hidden="true">|</i>';
   // Columns at the right of the two small cards (web): Checklists = blue submitted, orange top = Spotter only share;
   // Untimely = full column per leg, red top = untimely share.
   const legC=l=>{const done=total('checklists'+l),sp=legSum([l],(x,c,r)=>Math.max(0,Math.min(x,Number(r['spotter'+l])||0)-c));return {done,sp,all:done+sp};};
   const ca=legC('Arrivals'),cdp=legC('Departures'),cmax=Math.max(1,ca.all,cdp.all),anim=!columnsShown||replayCharge?' is-animated':'';
   const col=(v,label,name,cls)=>{const share=v.all?Math.round(v.sp/v.all*100):0;return `<span class="coverage-col ${cls}" title="${name}: ${v.done} submitted · ${v.sp} Spotter only (${share}%)"><em>${v.sp?share+'%':''}</em><i><b style="height:${Math.round(v.all/cmax*1000)/10}%"><u style="height:${v.all?Math.round(v.sp/v.all*1000)/10:0}%"></u></b></i><small>${label}</small></span>`;};
   const timeCol=(v,label,name,cls)=>{const pct=v.n?Math.round(v.late/v.n*100):null;return `<span class="coverage-col is-timely ${cls}" title="${name}: ${v.n?(v.n-v.late)+' timely · '+v.late+' untimely ('+pct+'%)':'no checklists'}"><em>${pct===null?'—':pct+'%'}</em><i><b style="height:${v.n?100:0}%"><u style="height:${pct||0}%"></u></b></i><small>${label}</small></span>`;};
   const cols=(html,label)=>`<span class="coverage-cols${anim}" role="img" aria-label="${label}">${html}</span>`;
   const leg=(v,flights,name)=>`<div class="kpi-leg"><h3>${name} Flights</h3><strong>${flights}</strong><small><span>${v.c} covered</span>${sep}<span class="${v.late?'is-untimely-text':''}">${v.late} untimely</span></small>${v.svg}</div>`;
   totals.className='coverage-kpis';
   totals.innerHTML=`<div class="kpi-legs">${leg(arr,total('expectedArrivals'),'Arrival')}${leg(dep,total('expectedDepartures'),'Departure')}</div>`
    +`<div class="kpi-mini"><strong>${total('submittedChecklists')}</strong><span>Checklists Submitted</span><small><span>Arr ${total('checklistsArrivals')}</span>${sep}<span>Dep ${total('checklistsDepartures')}</span></small>${cols(col(ca,'Arr','Arrivals','is-arrivals')+col(cdp,'Dep','Departures','is-departures'),`Arrivals ${ca.done} submitted, ${ca.sp} Spotter only; Departures ${cdp.done} submitted, ${cdp.sp} Spotter only`)}</div>`
    +`<div class="kpi-mini is-untimely"><strong ${allPct===null?'':`data-charge-number="${allPct}" data-charge-digits="1" data-charge-suffix="%" data-charge-key="timely-${esc(d.station)}-${esc(d.account)}"`}>${allPct===null?'—':allPct.toFixed(1)+'%'}</strong><span>Untimely Rate</span><small><span>Timely ${allN-allLate}</span>${sep}<span>Untimely ${allLate}</span></small>${cols(timeCol(ua,'Arr','Arrivals','is-arrivals')+timeCol(ud,'Dep','Departures','is-departures'),'Untimely arrivals and departures')}</div>`;}
  const [heading,,method,,,auditTable]=overview.children;
  const audit=document.createElement('section');
  audit.className='has-panel coverage-audit';
  audit.innerHTML='<h2>Daily submissions <small>Audit view</small></h2>';
  audit.append(auditTable);
  for(const row of audit.querySelectorAll('tr')){
   const day=d.daily[row.rowIndex-1];
   row.insertAdjacentHTML('beforeend',day?`<td>${day.expectedFlights?Math.round(100*day.coveredFlights/day.expectedFlights)+'%':'—'}</td>`:'<th scope="col">Coverage</th>');
  }
  const coverage=document.createElement('div'),detail=document.createElement('div');
  coverage.className='coverage-overview-grid';detail.className='coverage-detail-grid';
  coverage.append(gauge);
  if(qaLayout)coverage.insertAdjacentHTML('beforeend',qaOverview(k));
  else coverage.append(scopeTable);
  detail.append(arrivalChart,departureChart);
  // QA account view: "STATION / ACCOUNT" sits at the right, and the account can be switched here among the station's accounts.
  if(qaLayout&&d.station!=='ALL'){const accounts=[...new Set((d.scopes||[]).filter(sc=>sc.station===d.station).map(sc=>sc.account))].sort(),choices=[...($('dashboard-account').options[0]?.value==='ALL'?[['ALL','All accounts']]:[]),...accounts.map(a=>[a,a])];heading.classList.add('coverage-scope-head');heading.innerHTML='<span class="scope-station">'+esc(d.station)+'</span><i class="scope-sep" aria-hidden="true"></i>'+(choices.length>1?`<select data-qa-account aria-label="Account">${choices.map(([v,t])=>`<option value="${esc(v)}" ${v===d.account?'selected':''}>${esc(t)}</option>`).join('')}</select>`:'<span class="scope-account">'+esc(d.account==='ALL'?'All accounts':d.account)+'</span>');}
  const sections=[heading,...[overview.querySelector('.pbb-account-flights')].filter(Boolean),totals,coverage,detail];
  // QA page: the daily audit table is dropped; the Arrival/Departure charts show the same per-day numbers.
  results.replaceChildren(...sections,...(qaLayout?[]:[audit]));
  if(qaLayout&&d.account!=='ALL'){
   const panel=coverage.querySelector('.has-qa-overview');recordTable.querySelector('h2')?.remove();panel.append(...recordTable.childNodes);
   // Account view: the two calendars sit beside Total Completion, Checklist details moves below them (full width).
   const pair=document.createElement('div');pair.className='coverage-cal-pair';pair.append(arrivalChart,departureChart);
   panel.classList.add('is-below');panel.replaceWith(pair);detail.replaceChildren(panel);
   const holder=document.createElement('div');holder.innerHTML=driverList(d);if(holder.firstElementChild)results.append(holder.firstElementChild);
  }else if(!qaLayout)results.append(recordTable);
  // Account view: Flight schedule (Arrivals / Departures) sits right above Checklist details.
  {const flights=results.querySelector('.pbb-account-flights'),target=qaLayout&&d.account!=='ALL'?detail:recordTable;if(flights&&target.isConnected)target.before(flights);}
  // Account view: each flight's completion sits above the flight schedule.
  {const html=qaLayout?flightCompletion(k):'',flights=results.querySelector('.pbb-account-flights');if(html&&flights){const holder=document.createElement('div');holder.innerHTML=html;flights.before(holder.firstElementChild);}}
  applyCalPick();
  applyCoverageFilter();
  results.querySelectorAll('.has-totals strong,.coverage-kpis strong,.has-chart-summary strong').forEach((number,index)=>{
   if(number.dataset.chargeNumber!==undefined)return;
   const value=Number(number.textContent.replaceAll(',','').trim());
   if(!Number.isFinite(value))return;
   number.dataset.chargeNumber=value;number.dataset.chargeKey='qa-count-'+index;
  });
  fitChart(d);
  // Replay the charge animation when the user changes what is shown; the 30-second auto refresh keeps values still.
  columnsShown=true;
  window.chargeDashboard?.(results,{replay:replayCharge});replayCharge=false;
  window.dispatchEvent(new CustomEvent('has-pbb-dashboard-ready'));
  $('has-status').textContent='Updated '+new Date().toLocaleTimeString('en-US')+' · Refreshes every 30 seconds';
 }catch(e){if(version!==requestVersion)return;if(e.status===403&&initial&&document.body.dataset.pbbScope){delete document.body.dataset.pbbScope;return load(true);}if(e.status===403){$('dashboard-results').replaceChildren();$('dashboard-panel').hidden=true;dashboardRecords=[];chartObserver?.disconnect();}$('has-status').textContent=e.message;}}
 let coverageFilter='all',replayCharge=false,columnsShown=false;
 function applyCoverageFilter(){
  for(const button of document.querySelectorAll('[data-coverage-filter]'))button.setAttribute('aria-pressed',String(button.dataset.coverageFilter===coverageFilter));
  for(const card of document.querySelectorAll('[data-qa-scope]'))card.hidden=coverageFilter!=='all'&&(card.dataset.covered==='true')!==(coverageFilter==='covered');
 }
 const onStationPick=async event=>{
  if(event.target.matches('[data-qa-account]')){$('dashboard-account').value=event.target.value;coverageFilter='all';replayCharge=true;await load();$('dashboard-results').querySelector('[data-qa-account]')?.focus();return;}
  if(!event.target.matches('[data-qa-station]'))return;
  $('dashboard-station').value=event.target.value;
  $('dashboard-account').value='ALL';
  coverageFilter='all';replayCharge=true;
  await load();
  $('dashboard-panel').querySelector('[data-qa-station], [data-qa-scope]')?.focus();
 };
 async function editDriver(id,trigger){
  trigger.disabled=true;
  try{
   const path='/employee-admin-api/pbb?'+new URLSearchParams({station:$('dashboard-station').value,account:$('dashboard-account').value});
   const data=await apiJson(path),person=data.employees.find(row=>row.id===id);
   if(!person?.canEdit)throw Error('You do not have permission to edit this employee’s PBB settings.');
   const training=pbbTrainingStation(person.station);
   const keys=training?[]:['pbbId','pbbExpiry',...(data.canViewMsc!==false?['pbbMscId','pbbMscExpiry']:[])];
   const labels={pbbId:'PBB ID',pbbExpiry:'Valid through',pbbMscId:'MSC PBB ID',pbbMscExpiry:'MSC valid through'};
   const dialog=document.createElement('dialog');dialog.className='coverage-pbb-editor';
   dialog.setAttribute('aria-labelledby','coverage-pbb-edit-title');
   dialog.innerHTML='<form><h2 id="coverage-pbb-edit-title">'+(training?'Edit PBB training':'Edit PBB ID')+'</h2><p>'+esc(person.name)+'</p><fieldset>'+(training?'<label class="coverage-pbb-training"><input type="checkbox" name="pbbTraining"'+(person.pbbId===PBB_TRAINING_ID&&person.pbbExpiry===PBB_TRAINING_EXPIRY?' checked':'')+'><span>'+esc(PBB_TRAINING_LABEL)+'</span></label>':'')+keys.map(key=>'<label>'+labels[key]+'<input name="'+key+'" type="'+(key.endsWith('Expiry')?'date':'text')+'" '+(key.endsWith('Expiry')?'':'maxlength="80"')+'></label>').join('')+'</fieldset><p role="status" aria-live="polite"></p><footer><button type="button">Cancel</button><button type="submit">Save</button></footer></form>';
   document.body.append(dialog);const form=dialog.querySelector('form'),status=dialog.querySelector('[role=status]');let saving=false;
   for(const key of keys)form.elements[key].value=person[key]||'';
   dialog.querySelector('button[type=button]').onclick=()=>dialog.close();
   dialog.oncancel=event=>{if(saving)event.preventDefault();};dialog.onclose=()=>dialog.remove();
   form.onsubmit=async event=>{event.preventDefault();if(saving)return;
    const values=training?(checked=>({pbbId:checked?PBB_TRAINING_ID:'',pbbExpiry:checked?PBB_TRAINING_EXPIRY:''}))(form.elements.pbbTraining.checked):Object.fromEntries(keys.map(key=>[key,form.elements[key].value.trim()]));
    for(const [idKey,dateKey] of [['pbbId','pbbExpiry'],['pbbMscId','pbbMscExpiry']])if(keys.includes(idKey)&&Boolean(values[idKey])!==Boolean(values[dateKey])){status.textContent='Enter each PBB ID together with its valid-through date.';return;}
    saving=true;form.querySelectorAll('button,fieldset').forEach(el=>el.disabled=true);status.textContent='Saving…';
    try{await apiJson(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:person.id,revision:data.revision,...values})});dialog.close();await load();$('has-status').textContent='PBB settings saved.';}
    catch(error){status.textContent=error.message;}
    finally{saving=false;form.querySelectorAll('button,fieldset').forEach(el=>el.disabled=false);}
   };
   dialog.showModal();
  }catch(error){$('has-status').textContent=error.message;}finally{trigger.disabled=false;}
 }

 const onResultsClick=async event=>{
  const edit=event.target.closest("[data-edit-pbb]");if(edit){await editDriver(edit.dataset.editPbb,edit);return;}
  const duties=event.target.closest('[data-ops-duties]');if(duties){await editOpsDuties(duties);return;}
  const filter=event.target.closest('[data-coverage-filter]');
  if(filter){coverageFilter=filter.dataset.coverageFilter;applyCoverageFilter();return;}
  const scope=event.target.closest('[data-qa-scope]'),back=event.target.closest('[data-qa-back]');
  if(qaLayout&&(scope||back)){
   const station=$('dashboard-station'),account=$('dashboard-account');
   if(back){if(account.value!=='ALL')account.value='ALL';else station.value='ALL';}
   else if(scope.dataset.qaStationScope){station.value=scope.dataset.qaStationScope;account.value=scope.dataset.qaScope;}else if(station.value==='ALL')station.value=scope.dataset.qaScope;else account.value=scope.dataset.qaScope;
   coverageFilter='all';replayCharge=true;await load();(scopeNav.querySelector('[data-qa-back]')||$('dashboard-panel').querySelector('[data-qa-scope], [data-qa-station]'))?.focus();return;
  }
  const button=event.target.closest('[data-download-pdf]');if(!button)return;const record=dashboardRecords.find(r=>r.id===button.dataset.downloadPdf);if(!record)return;button.disabled=true;
  try{const response=await fetch(resolveApiBase()+'/has-pbb-api/dashboard/records/'+encodeURIComponent(button.dataset.downloadPdf)+'/pdf'+(qa?'?qa=1':''),{headers:await authHeaders(),cache:'no-store'});
   if(!response.ok){const data=await response.json();throw Error(data.error||'Unable to download PDF.');}
   const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');link.href=url;
   link.download=requestDownloadName(record.movement||record.type,{...record,account:record.airline||record.account,submitterName:record.operators.driver});link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){$('has-status').textContent=e.message;}finally{button.disabled=false;}
 };
 for(const element of [$('dashboard-results'),scopeNav]){element.addEventListener('change',onStationPick);element.addEventListener('click',onResultsClick);}
 $('dashboard-results').addEventListener('click',event=>{const cell=event.target.closest('[data-cal-day]');if(cell){pickCalDay(cell);return;}if(event.target.closest('[data-cal-clear]')){calPick=null;applyCalPick();}});
 $('dashboard-results').addEventListener('keydown',event=>{const cell=event.target.closest('[data-cal-day]');if(cell&&(event.key==='Enter'||event.key===' ')){event.preventDefault();pickCalDay(cell);}});
 async function refreshScheduleTotals(){const filters=Object.fromEntries(['station','account','start','end'].map(key=>[key,$('dashboard-'+key).value]));await load(true);for(const [key,value] of Object.entries(filters))if(key==='start'||key==='end'||[...$('dashboard-'+key).options].some(option=>option.value===value))$('dashboard-'+key).value=value;await load();}
 window.addEventListener('storage',event=>{if(event.key==='has-pbb-schedule-revision'&&!$('dashboard-panel').hidden)refreshScheduleTotals();});
 window.addEventListener('focus',()=>{if(!$('dashboard-panel').hidden)load();});
 // Home (home-dashboard.js): the account picked at the top of the page changed.
 window.addEventListener('has-pbb-dashboard-scope',()=>{replayCharge=true;void load(true);});
 $('dashboard-form').onsubmit=e=>{e.preventDefault();replayCharge=true;load();};$('dashboard-station').onchange=$('dashboard-account').onchange=()=>{replayCharge=true;load();};
 requireServiceLogin(async()=>{await load(true);timer=setInterval(()=>load($('dashboard-panel').hidden),30000);});window.addEventListener('pagehide',()=>{clearInterval(timer);chartObserver?.disconnect();});
})();

