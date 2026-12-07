(() => {
 const $=id=>document.getElementById(id),esc=escapeHtml;let timer,chartObserver,requestVersion=0,dashboardRecords=[];
 // qaLayout: QA coverage layout (both pages). qa: QA data and permissions (qa.html only; the PBB dashboard page sets data-pbb-mode="dashboard").
 const qaLayout=document.body.classList.contains('qa-workspace'),qa=qaLayout&&document.body.dataset.pbbMode!=='dashboard';
 const scopeNav=document.createElement('div');scopeNav.className='qa-scope-nav';scopeNav.hidden=true;if(qaLayout)$('dashboard-form').append(scopeNav);
 const monthNav=document.createElement('nav');monthNav.className='has-month-navigation';monthNav.setAttribute('aria-label','Checklist month');monthNav.innerHTML='<button type="button" data-month-step="-1" aria-label="Previous month">‹</button><label>Month<input type="month" id="dashboard-month" aria-label="Checklist month"></label><button type="button" data-month-step="1" aria-label="Next month">›</button><span id="dashboard-month-label" aria-live="polite"></span>';$('dashboard-form').before(monthNav);
 function setMonth(value){if(!/^\d{4}-\d{2}$/.test(value))return;const [year,month]=value.split('-').map(Number);if(year<1900||year>9998||month<1||month>12)return;$('dashboard-start').value=value+'-01';$('dashboard-end').value=value+'-'+new Date(Date.UTC(year,month,0)).getUTCDate();load();}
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
 function qaOverview(d){
  const station=d.station!=='ALL',account=d.account!=='ALL';
  const title=account?d.station+' / '+d.account:station?d.station+' accounts':'Company PBB coverage by station';
  const groups=new Map();
  for(const row of d.byScope){
   const key=station?row.account:row.station;
   const group=groups.get(key)||{expectedFlights:0,coveredFlights:0,spotterPartialFlights:0,driverPartialFlights:0};
   for(const metric of Object.keys(group))group[metric]+=row[metric]||0;
   groups.set(key,group);
  }
  const cards=[...groups].sort(([a],[b])=>Number(b==='LAX')-Number(a==='LAX')||a.localeCompare(b)).map(([key,row])=>{
   const rate=row.expectedFlights?Math.min(100,Math.round(row.coveredFlights/row.expectedFlights*100)):null;
   // After the blue completed arc: orange = Spotter part only, purple = Driver part only (scheduled flights, checklist not complete).
   const share=n=>row.expectedFlights&&n?Math.max(1,Math.round(n/row.expectedFlights*100)):0,base=rate||0;
   const spotter=Math.min(100-base,share(row.spotterPartialFlights)),driver=Math.min(100-base-spotter,share(row.driverPartialFlights));
   const flights=n=>n+' flight'+(n===1?'':'s');
   const label=rate===null?'No scheduled flights':rate+'% covered'+(row.spotterPartialFlights?' · '+flights(row.spotterPartialFlights)+' Spotter only':'')+(row.driverPartialFlights?' · '+flights(row.driverPartialFlights)+' Driver only':'');
   const arc=(color,end)=>'<circle cx="80" cy="80" r="58" fill="none" stroke="'+color+'" stroke-width="13" stroke-linecap="round" pathLength="100" data-charge-arc="'+end+'" stroke-dasharray="'+end+' 100" transform="rotate(-90 80 80)"/>';
   const partialKind=row.coveredFlights?'':row.spotterPartialFlights?'spotter':row.driverPartialFlights?'driver':'';
   return '<button type="button" class="has-qa-scope" data-qa-scope="'+esc(key)+'" data-covered="'+Boolean(row.coveredFlights)+'" data-partial="'+partialKind+'" title="'+esc(key+' · '+label)+'"><strong>'+esc(key)+'</strong><svg class="has-progress-ring" data-charge-percent="'+(rate===null?'':rate)+'" data-charge-key="'+esc(title+'/'+key)+'" viewBox="0 0 160 160" role="img" aria-label="'+esc(label)+'"><circle cx="80" cy="80" r="58" fill="none" stroke="#dbe8f5" stroke-width="13"/>'+(driver?arc('#6a4ce2',base+spotter+driver):'')+(spotter?arc('#f47230',base+spotter):'')+(rate?'<circle cx="80" cy="80" r="58" fill="none" stroke="#258be8" stroke-width="13" stroke-linecap="round" pathLength="100" stroke-dasharray="'+rate+' 100" transform="rotate(-90 80 80)"/>':'')+'<text x="80" y="89" text-anchor="middle" font-size="30" font-weight="700" fill="#205f9e">'+(rate===null?'—':rate+'%')+'</text></svg></button>';
  }).join('');
  const stationOptions=[...$('dashboard-station').options].map(({value})=>
   `<option value="${esc(value)}" ${d.station===value?'selected':''}>${value==='ALL'?'All stations':esc(value)}</option>`).join('');
  // Back button and Station picker sit in the date form row (right side), not inside this panel.
  const canUp=key=>$('dashboard-'+key).options[0]?.value==='ALL';
  scopeNav.innerHTML=(account&&canUp('account')?`<button type="button" data-qa-back>← All accounts in ${esc(d.station)}</button>`:'')+(station&&canUp('station')?`<label class="coverage-station-picker">Station <select data-qa-station>${stationOptions}</select></label>`:'');
  scopeNav.hidden=!scopeNav.innerHTML;
  const legend=account?'':'<div class="coverage-legend"><span><i class="is-done"></i>Completed</span><span><i class="is-partial"></i>Spotter only</span><span><i class="is-driver"></i>Driver only</span></div>';
  const filters=account?'':'<div class="coverage-filters" aria-label="Coverage filter"><button type="button" data-coverage-filter="all">All</button><button type="button" data-coverage-filter="covered">With coverage</button><button type="button" data-coverage-filter="uncovered">No coverage</button></div>';
  // Account view: this panel holds Checklist details (moved in by load()); the driver list goes to the bottom panel.
  return account?'<section class="has-panel has-qa-overview has-checklist-details"><h2>Checklist details</h2></section>':`<section class="has-panel has-qa-overview"><h2>${esc(title)}</h2><div class="coverage-toolbar">${filters}</div>${legend}<div class="has-chart-grid has-qa-grid">${cards||'<p>No PBB scopes available.</p>'}</div></section>`;
 }
 const daysLeft=(expiry,today)=>Math.round((Date.parse(expiry+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/864e5);
 // Account view: employees of this account with a PBB license that has not expired (Pacific time), soonest expiry first.
 function driverList(d){
  const info=d.drivers;if(!info||!info.list)return '';
  const lic=l=>{const left=daysLeft(l.expiry,info.today);return '<span class="coverage-license'+(left<=30?' is-soon':'')+'">'+(l.terminal?'<b>'+esc(l.terminal)+'</b> ':'')+esc(l.expiry)+' <small>('+(left===0?'expires today':left+' day'+(left===1?'':'s')+' left')+')</small></span>';};
  return '<section class="has-panel coverage-driver-list" aria-label="Valid PBB drivers"><h2>Valid PBB drivers</h2>'+(info.list.length?'<div class="has-table-wrap"><table><thead><tr><th>#</th><th>Employee</th><th>Title</th><th>Account</th><th>Valid PBB license · Expiry</th><th aria-label="Actions"></th></tr></thead><tbody>'+info.list.map((p,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(p.name||'—')+'</td><td>'+esc(p.position||'—')+'</td><td>'+esc(p.station+' / '+p.account)+'</td><td>'+p.licenses.map(lic).join('')+'</td><td><button type="button" data-edit-pbb="'+esc(p.id)+'" aria-label="Edit PBB ID for '+esc(p.name)+'">Edit</button></td></tr>').join('')+'</tbody></table></div>':'<p class="has-empty-checklists">No employees in this account have a valid PBB license.</p>')+'</section>';
 }
 function submittedTime(value){const date=new Date(value);if(Number.isNaN(date.getTime()))return esc(value);const part=options=>Object.fromEntries(new Intl.DateTimeFormat('en-US',options).formatToParts(date).map(item=>[item.type,item.value])),d=part({year:'numeric',month:'2-digit',day:'2-digit'}),t=part({hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZoneName:'short'});/* Shown in the viewer's local time; the UTC value stays in the tooltip. */return '<time class="has-submitted-time" datetime="'+esc(value)+'" title="'+esc(date.toISOString())+'"><span>'+d.year+'-'+d.month+'-'+d.day+'</span><span>'+t.hour+':'+t.minute+':'+t.second+' '+esc(t.timeZoneName||'')+'</span></time>';}
 const headings='<th>Expected flights</th><th>Submitted flights</th><th>Submitted checklists</th><th>In progress</th>';
 const cells=r=>`<td>${r.expectedFlights}</td><td>${r.submittedFlights}</td><td>${r.submittedChecklists}</td><td>${r.pending}</td>`;
 const dailyHeadings='<th>Expected arrivals</th><th>Submitted arrivals</th><th>Expected departures</th><th>Submitted departures</th><th>Submitted checklists</th><th>In progress</th>';
 const dailyCells=r=>`<td>${r.expectedArrivals??'—'}</td><td>${r.submittedArrivals??'—'}</td><td>${r.expectedDepartures??'—'}</td><td>${r.submittedDepartures??'—'}</td><td>${r.submittedChecklists}</td><td>${r.pending}</td>`;
 // Spotter / Driver share as a pie: one color per person (top 10), the rest as "Others"; shown percentages add up to 100%.
 function leaderPanel(role,info,showAccounts){
  const label=role==='spotter'?'Spotter':'Driver',total=info?.checklists||0,top=info?.top||[],pct=n=>total?Math.round(n/total*100):0,max=Math.max(1,...top.map(p=>p.count));
  // Bar length is relative to the most frequent person, so the leader fills the track; the % stays the true share.
  const rows=top.map((p,i)=>{const w=Math.round(p.count/max*100);return `<li><span class="leader-rank">${i+1}</span><span class="leader-name">${esc(p.name)}<small>${p.count} checklist${p.count===1?'':'s'} · Arr ${p.arrivals} · Dep ${p.departures}${showAccounts&&p.accounts.length?' · '+esc(p.accounts.join(', ')):''}</small></span><span class="leader-bar"><b style="width:${w}%" data-charge-width="${w}" data-charge-key="leader-${role}-${i}"></b></span><strong data-charge-number="${pct(p.count)}" data-charge-suffix="%" data-charge-key="leader-pct-${role}-${i}">${pct(p.count)}%</strong></li>`;}).join('');
  return `<section class="has-panel coverage-leaders is-${role}"><h2>${label}</h2>${rows?`<ol>${rows}</ol>`:`<p class="has-empty-checklists">No ${label} signatures in this date range.</p>`}</section>`;
 }
 const legName={Arrivals:'Arrival',Departures:'Departure'};
 // One card per leg: completion % and done / expected, Spotter / Driver part progress, outstanding count and a completion ring.
 // Bars, ring and numbers use dashboard-charge.js, so they animate in like the other cards.
 function legChart(d,leg){
  const num=v=>Number(v)||0,noun=leg.toLowerCase(),key=`${leg}-${esc(d.station)}-${esc(d.account)}`,sum=f=>d.daily.reduce((n,r)=>n+f(r),0);
  const expected=sum(r=>num(r['expected'+leg])),cap=v=>Math.min(expected,v),done=cap(sum(r=>Math.min(num(r['expected'+leg]),num(r['covered'+leg]))));
  const share=v=>expected?Math.round(v/expected*1000)/10:0,pct=v=>expected?share(v).toFixed(1)+'%':'—';
  const charge=(v,k)=>expected?`data-charge-number="${share(v)}" data-charge-digits="1" data-charge-suffix="%" data-charge-key="${k}-${key}"`:'';
  const part=(role,label)=>{const v=cap(sum(r=>num(r[role+leg])));return `<li class="is-${role}" title="${label}: ${v} of ${expected} (${pct(v)})"><span class="leg-part-name">${label}</span><span class="leg-part-bar"><b style="width:${share(v)}%" data-charge-width="${share(v)}" data-charge-key="leg-${role}-bar-${key}"><u></u></b></span><span class="leg-part-count">${v}/${expected}</span></li>`;};
  const clip='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4.5" width="14" height="16.5" rx="2.5"/><path d="M9 4.5V3.6c0-.6.4-1.1 1-1.1h4c.6 0 1 .5 1 1.1v.9"/><path d="M9 13l2.2 2.2L15.5 11"/></svg>';
  return `<section class="has-chart-card leg-card leg-card--${noun}"><header class="leg-card-head"><span class="leg-card-icon" aria-hidden="true"></span><div class="leg-card-title"><h2 class="leg-card-label">${legName[leg]}</h2><p class="leg-card-sub">Flight checklists</p></div><p class="leg-card-count"><em>${expected} flight${expected===1?'':'s'}</em></p></header><div class="leg-summary"><div class="leg-summary-completion"><svg class="leg-ring" viewBox="0 0 40 40" data-charge-percent="${expected?share(done):''}" data-charge-key="leg-ring-${key}" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke="#e3e9f1" stroke-width="5"/><circle cx="20" cy="20" r="15" fill="none" stroke="#2f7de1" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="${share(done)} 100" transform="rotate(-90 20 20)"/></svg><p class="leg-summary-rate"><strong ${charge(done,'leg-pct')}>${pct(done)}</strong><span>Completion</span></p></div><p class="leg-summary-done"><strong><b data-charge-number="${done}" data-charge-key="leg-done-${key}">${done}</b> / ${expected}</strong><span>${expected-done} outstanding</span></p></div><ul class="leg-parts">${part('spotter','Spotter')}${part('driver','Driver')}</ul><footer class="leg-card-foot"><div class="leg-out">${clip}<span>Outstanding checklists</span><strong data-charge-number="${expected-done}" data-charge-key="leg-out-${key}">${expected-done}</strong></div></footer></section>`;
 }
 function charts(d,plotWidth=550){
  const sum=key=>d.daily.reduce((n,r)=>n+r[key],0),expected=sum('expectedFlights'),covered=sum('coveredFlights'),percent=expected?Math.min(100,Math.round(covered/expected*100)):0;
  return `<div class="has-chart-grid">${legChart(d,'Arrivals',plotWidth)}${legChart(d,'Departures',plotWidth)}<section class="has-chart-card"><h2>PBB coverage</h2><svg class="has-progress-ring" data-charge-percent="${expected?percent:''}" data-charge-key="coverage-${esc(d.station)}-${esc(d.account)}" viewBox="0 0 160 160" role="img" aria-label="${covered} of ${expected} expected flights submitted"><circle cx="80" cy="80" r="58" fill="none" stroke="#dbe8f5" stroke-width="13"/><circle cx="80" cy="80" r="58" fill="none" stroke="#258be8" stroke-width="13" stroke-linecap="round" pathLength="100" stroke-dasharray="${percent} 100" transform="rotate(-90 80 80)"/><text x="80" y="83" text-anchor="middle" font-size="30" font-weight="700" fill="#205f9e">${!expected?'—':percent+'%'}</text><text x="80" y="105" text-anchor="middle" font-size="10" fill="#7c91a5">flights covered</text></svg><p>${covered} / ${expected} expected flights covered</p><div class="has-chart-summary"><span><strong>${expected}</strong> flights expected</span><span><strong>${covered}</strong> flights covered</span></div></section></div>`;
 }
 function fitChart(d){
  chartObserver?.disconnect();const plots=[...$('dashboard-results').querySelectorAll('.has-chart-scroll[data-leg]')],widths=new Map();
  // Floor the real (sub-pixel) width so the chart never overflows by a fraction and shows a scrollbar.
  const resize=()=>{for(const plot of plots){const width=Math.floor(plot.getBoundingClientRect().width)-1;if(width===widths.get(plot))continue;widths.set(plot,width);const holder=document.createElement('div');holder.innerHTML=legChart(d,plot.dataset.leg,width);plot.replaceChildren(holder.querySelector('.has-bars'));}};
  resize();if(window.ResizeObserver){chartObserver=new ResizeObserver(resize);plots.forEach(plot=>chartObserver.observe(plot));}
 }
 async function load(initial=false){const version=++requestVersion;try{
  const query=new URLSearchParams();if(qa)query.set('qa','1');if(initial&&!qa){const link=new URLSearchParams(location.search);for(const key of ['station','account'])if(link.has(key))query.set(key,link.get(key));}if(!initial){query.set('station',$('dashboard-station').value);query.set('account',$('dashboard-account').value);query.set('start',$('dashboard-start').value);query.set('end',$('dashboard-end').value);}
  const d=await apiJson('/has-pbb-api/dashboard?'+query);if(version!==requestVersion)return;$('dashboard-panel').hidden=false;dashboardRecords=d.records;
  if(qa)$('qa-account-settings').hidden=!d.canManageAccounts;
  if(initial||qaLayout||d.opsTeam){let reset=false;for(const key of ['station','account']){const select=$('dashboard-'+key),previous=initial?d[key]:select.value;select.innerHTML=(qa||d.opsTeam&&key==='account'||qaLayout&&new Set(d.scopes.map(s=>s[key])).size>1?`<option value="ALL">All ${key==='station'?'stations':'accounts'}</option>`:'')+[...new Set(d.scopes.map(s=>s[key]))].sort().map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');if([...select.options].some(option=>option.value===previous))select.value=previous;else if(qaLayout&&select.options[0]?.value==='ALL'){select.value='ALL';reset=true;}}if(initial){$('dashboard-start').value=d.start;$('dashboard-end').value=d.end;}else if(reset){await load();return;}}
  $('dashboard-month').value=d.start.slice(0,7);$('dashboard-month-label').textContent=d.start+' – '+d.end;
  const total=key=>d.daily.reduce((sum,r)=>sum+r[key],0),title=d.opsTeam?'LAX/OPS employee participation'+(d.account==='ALL'?' - All accounts':' - '+d.account):d.station==='ALL'&&d.account==='ALL'?'Overall statistics':`${d.station==='ALL'?'All stations':d.station} / ${d.account==='ALL'?'All accounts':d.account}`;
  $('dashboard-results').innerHTML=`<section class="has-panel"><h2>${esc(title)}</h2><div class="has-totals"><div><strong>${total('expectedArrivals')}</strong>Expected arrivals</div><div><strong>${total('expectedDepartures')}</strong>Expected departures</div><div><strong>${total('submittedChecklists')}</strong>Checklists submitted<small>Arrivals ${total('checklistsArrivals')} · Departures ${total('checklistsDepartures')}</small></div></div><small>Expected movements include Arrival and Departure, plus Tow Off and Tow In when a tow checklist is started for that day. Each movement counts once after a bridge checklist has both signatures. Additional bridge checklists count separately. Coverage includes scheduled movements only.</small>${charts(d)}<h3>Daily submissions</h3><div class="has-table-wrap"><table><thead><tr><th>Date</th>${dailyHeadings}</tr></thead><tbody>${d.daily.map(r=>`<tr><td>${r.date}</td>${dailyCells(r)}</tr>`).join('')}</tbody></table></div></section><section class="has-panel"><h2>By station and account</h2><div class="has-table-wrap"><table><thead><tr><th>Station</th><th>Account</th><th>Arrivals / week</th><th>Departures / week</th>${headings}</tr></thead><tbody>${d.byScope.map(r=>`<tr><td>${esc(r.station)}</td><td>${esc(r.account)}</td><td>${r.weeklyArrivals}</td><td>${r.weeklyDepartures}</td>${cells(r)}</tr>`).join('')}</tbody></table></div></section><section class="has-panel"><h2>Checklist details</h2><div class="has-table-wrap"><table><thead><tr><th>Station / Account</th><th>Date</th><th>Flight / Gate</th><th>Operation</th><th>Bridge</th><th>Driver</th><th>Spotter</th><th>Submitted</th><th>PDF</th></tr></thead><tbody>${d.records.map(r=>`<tr><td>${esc(r.station)} / ${esc(r.account)}</td><td>${r.date}</td><td>${esc(r.flightNo)} / ${esc(r.gate)}</td><td>${({'tow-off':'Tow Off','tow-in':'Tow In',arrival:'Arrival',departure:'Departure'})[r.movement||r.type]||'Arrival'}</td><td>${r.bridge}</td><td>${esc(r.operators.driver||'—')}</td><td>${esc(r.operators.spotter||'—')}</td><td>${r.completedAt?submittedTime(r.completedAt):r.spotterSubmittedAt?'Spotter complete':'In progress'}</td><td>${(r.completedAt||r.spotterSubmittedAt)&&r.pdfAvailable!==false?`<button type="button" data-download-pdf="${esc(r.id)}">${r.completedAt?'Download':'Download Spotter'}</button>`:(r.completedAt||r.spotterSubmittedAt)?'Expired · 90 days':'—'}</td></tr>`).join('')}</tbody></table></div></section>`;
  const results=$('dashboard-results');
  const [overview,scopeTable,recordTable]=results.children;
  recordTable.classList.add('has-checklist-details');if(!d.records.length)recordTable.querySelector('.has-table-wrap').insertAdjacentHTML('beforebegin','<p class="has-empty-checklists">No checklists for this date range.</p>');const labels=['Station / Account','Date','Flight / Gate','Operation','Bridge','Driver','Spotter','Submitted','PDF'];for(const row of recordTable.querySelectorAll('tbody tr'))[...row.cells].forEach((cell,index)=>cell.dataset.label=labels[index]);
  const chart=overview.querySelector('.has-chart-grid');
  const [arrivalChart,departureChart,gauge]=chart.children;
  const totals=overview.querySelector('.has-totals');
  const expected=total('expectedFlights'),covered=total('coveredFlights');
  totals.insertAdjacentHTML('beforeend',`<div class="coverage-kpi"><strong ${expected?`data-charge-number="${Math.round(100*covered/expected)}" data-charge-suffix="%" data-charge-key="coverage-kpi-${esc(d.station)}-${esc(d.account)}"`:""}>${expected?Math.round(100*covered/expected)+'%':'—'}</strong>PBB coverage <small>${covered} / ${expected} scheduled</small></div>`);
  if(d.drivers)totals.insertAdjacentHTML('beforeend',`<div class="coverage-drivers" title="PBB license not expired"><strong>${d.drivers.valid}</strong>Valid PBB drivers</div>`);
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
  if(qaLayout)coverage.insertAdjacentHTML('beforeend',qaOverview(d));
  else coverage.append(scopeTable);
  detail.append(arrivalChart,departureChart);
  const sections=[heading,totals,coverage,detail];
  if(d.drivers?.leaders){const people=document.createElement('div');people.className='coverage-detail-grid coverage-people-grid';people.innerHTML=leaderPanel('spotter',d.drivers.leaders.spotter,d.account==='ALL')+leaderPanel('driver',d.drivers.leaders.driver,d.account==='ALL');sections.push(people);}
  // QA page: the daily audit table is dropped; the Arrival/Departure charts show the same per-day numbers.
  results.replaceChildren(...sections,...(qaLayout?[]:[audit]));
  if(qaLayout&&d.account!=='ALL'){
   const panel=coverage.querySelector('.has-qa-overview');recordTable.querySelector('h2')?.remove();panel.append(...recordTable.childNodes);
   const holder=document.createElement('div');holder.innerHTML=driverList(d);if(holder.firstElementChild)results.append(holder.firstElementChild);
  }else if(!qaLayout)results.append(recordTable);
  applyCoverageFilter();
  results.querySelectorAll('.has-totals strong,.has-chart-summary strong').forEach((number,index)=>{
   if(number.dataset.chargeNumber!==undefined)return;
   const value=Number(number.textContent.replaceAll(',','').trim());
   if(!Number.isFinite(value))return;
   number.dataset.chargeNumber=value;number.dataset.chargeKey='qa-count-'+index;
  });
  fitChart(d);
  // Replay the charge animation when the user changes what is shown; the 30-second auto refresh keeps values still.
  window.chargeDashboard?.(results,{replay:replayCharge});replayCharge=false;
  window.dispatchEvent(new CustomEvent('has-pbb-dashboard-ready'));
  $('has-status').textContent='Updated '+new Date().toLocaleTimeString('en-US')+' · Refreshes every 30 seconds';
 }catch(e){if(version!==requestVersion)return;if(e.status===403){$('dashboard-results').replaceChildren();$('dashboard-panel').hidden=true;dashboardRecords=[];chartObserver?.disconnect();}$('has-status').textContent=e.message;}}
 let coverageFilter='all',replayCharge=false;
 function applyCoverageFilter(){
  for(const button of document.querySelectorAll('[data-coverage-filter]'))button.setAttribute('aria-pressed',String(button.dataset.coverageFilter===coverageFilter));
  for(const card of document.querySelectorAll('[data-qa-scope]'))card.hidden=coverageFilter!=='all'&&(card.dataset.covered==='true')!==(coverageFilter==='covered');
 }
 const onStationPick=async event=>{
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
   const keys=['pbbId','pbbExpiry',...(data.canViewMsc!==false?['pbbMscId','pbbMscExpiry']:[])];
   const labels={pbbId:'PBB ID',pbbExpiry:'Valid through',pbbMscId:'MSC PBB ID',pbbMscExpiry:'MSC valid through'};
   const dialog=document.createElement('dialog');dialog.className='coverage-pbb-editor';
   dialog.setAttribute('aria-labelledby','coverage-pbb-edit-title');
   dialog.innerHTML='<form><h2 id="coverage-pbb-edit-title">Edit PBB ID</h2><p>'+esc(person.name)+'</p><fieldset>'+keys.map(key=>'<label>'+labels[key]+'<input name="'+key+'" type="'+(key.endsWith('Expiry')?'date':'text')+'" '+(key.endsWith('Expiry')?'':'maxlength="80"')+'></label>').join('')+'</fieldset><p role="status" aria-live="polite"></p><footer><button type="button">Cancel</button><button type="submit">Save</button></footer></form>';
   document.body.append(dialog);const form=dialog.querySelector('form'),status=dialog.querySelector('[role=status]');let saving=false;
   for(const key of keys)form.elements[key].value=person[key]||'';
   dialog.querySelector('button[type=button]').onclick=()=>dialog.close();
   dialog.oncancel=event=>{if(saving)event.preventDefault();};dialog.onclose=()=>dialog.remove();
   form.onsubmit=async event=>{event.preventDefault();if(saving)return;
    const values=Object.fromEntries(keys.map(key=>[key,form.elements[key].value.trim()]));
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
  const filter=event.target.closest('[data-coverage-filter]');
  if(filter){coverageFilter=filter.dataset.coverageFilter;applyCoverageFilter();return;}
  const scope=event.target.closest('[data-qa-scope]'),back=event.target.closest('[data-qa-back]');
  if(qaLayout&&(scope||back)){
   const station=$('dashboard-station'),account=$('dashboard-account');
   if(back){if(account.value!=='ALL')account.value='ALL';else station.value='ALL';}
   else if(station.value==='ALL')station.value=scope.dataset.qaScope;else account.value=scope.dataset.qaScope;
   coverageFilter='all';replayCharge=true;await load();$('dashboard-panel').querySelector('[data-qa-back], [data-qa-scope], [data-qa-station]')?.focus();return;
  }
  const button=event.target.closest('[data-download-pdf]');if(!button)return;const record=dashboardRecords.find(r=>r.id===button.dataset.downloadPdf);if(!record)return;button.disabled=true;
  try{const response=await fetch(resolveApiBase()+'/has-pbb-api/dashboard/records/'+encodeURIComponent(button.dataset.downloadPdf)+'/pdf'+(qa?'?qa=1':''),{headers:await authHeaders(),cache:'no-store'});
   if(!response.ok){const data=await response.json();throw Error(data.error||'Unable to download PDF.');}
   const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');link.href=url;
   link.download=requestDownloadName(record.movement||record.type,{...record,submitterName:record.operators.driver});link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){$('has-status').textContent=e.message;}finally{button.disabled=false;}
 };
 for(const element of [$('dashboard-results'),scopeNav]){element.addEventListener('change',onStationPick);element.addEventListener('click',onResultsClick);}
 async function refreshScheduleTotals(){const filters=Object.fromEntries(['station','account','start','end'].map(key=>[key,$('dashboard-'+key).value]));await load(true);for(const [key,value] of Object.entries(filters))if(key==='start'||key==='end'||[...$('dashboard-'+key).options].some(option=>option.value===value))$('dashboard-'+key).value=value;await load();}
 window.addEventListener('storage',event=>{if(event.key==='has-pbb-schedule-revision'&&!$('dashboard-panel').hidden)refreshScheduleTotals();});
 window.addEventListener('focus',()=>{if(!$('dashboard-panel').hidden)load();});
 $('dashboard-form').onsubmit=e=>{e.preventDefault();replayCharge=true;load();};$('dashboard-station').onchange=$('dashboard-account').onchange=()=>{replayCharge=true;load();};
 requireServiceLogin(async()=>{await load(true);timer=setInterval(()=>load($('dashboard-panel').hidden),30000);});window.addEventListener('pagehide',()=>{clearInterval(timer);chartObserver?.disconnect();});
})();
