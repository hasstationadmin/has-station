(() => {
 const $=id=>document.getElementById(id),nav=$('qa-flight-nav');if(!nav)return;
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const days=['M','T','W','TH','F','SA','SU'],fullDays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
 let active=false,station='',data=null,version=0,busy=false,canViewPbb=true,canViewFlights=false;
 function switchView(flights,updateURL=true){
  active=flights&&canViewFlights;$('qa-flight-view').hidden=!active;$('qa-pbb-view').hidden=active;
  for(const [node,selected] of [[nav,active],[$('qa-pbb-nav'),!active]]){node.classList.toggle('is-active',selected);if(selected)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');}
  if(!active&&!canViewPbb)$('qa-pbb-view').hidden=true;
  if(updateURL)history.replaceState(null,'',active?'/QA#flight-schedule':'/QA');
  document.title=active?'QA · Flight Schedule':'QA · PBB';
  if(active)refresh();
  document.body.classList.remove('sidebar-open');const menu=document.querySelector('.menu-toggle');menu?.setAttribute('aria-expanded','false');document.querySelector('.sidebar-scrim').hidden=true;
 }
 function card(flight){return `<article class="qa-flight-card"><div class="qa-flight-info"><span class="qa-flight-account">${esc(flight.account)}</span><strong>${esc(flight.flightNo)}</strong><span class="qa-flight-time"><small>${flight.type==='arrival'?'STA':'STD'}</small><b>${esc(flight.time||'—')}</b></span></div><div class="qa-flight-days" aria-label="Operating days">${days.map((day,i)=>`<span class="${flight.days.includes(i+1)?'is-on':''}" title="${fullDays[i]}${flight.days.includes(i+1)?' · Operates':' · No flight'}" aria-label="${fullDays[i]}${flight.days.includes(i+1)?', operates':', no flight'}">${day}</span>`).join('')}</div></article>`;}
 function render(){
  const preferred=['LAX','SFO','JFK','DFW'];const rank=name=>{const index=preferred.indexOf(name);return index<0?preferred.length:index;};const stations=[...data.stations].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b));if(!stations.includes(station))station=stations[0]||'';
  const tabs=$('qa-station-tabs');
  if(tabs.dataset.stations!==JSON.stringify(stations)){tabs.dataset.stations=JSON.stringify(stations);tabs.innerHTML=stations.map((name,i)=>`<button type="button" role="tab" id="qa-station-${i}" aria-controls="qa-station-panel" data-station="${esc(name)}">${esc(name)}</button>`).join('');}
  for(const button of tabs.querySelectorAll('[data-station]')){const chosen=button.dataset.station===station;button.setAttribute('aria-selected',String(chosen));button.tabIndex=chosen?0:-1;if(chosen)$('qa-station-panel').setAttribute('aria-labelledby',button.id);}
  for(const type of ['arrival','departure']){const flights=data.flights.filter(f=>f.station===station&&f.type===type);$('qa-'+type+'-count').textContent=String(flights.length);$('qa-'+type+'-list').innerHTML=flights.map(card).join('')||`<p class="qa-flight-empty">No ${type} flights configured${station?' for '+esc(station):''}.</p>`;}
  $('qa-flight-status').textContent=stations.length?`${station} · Updated ${new Date(data.updatedAt).toLocaleTimeString('en-US')}`:'No flight schedules available within your permitted accounts.';
 }
 async function refresh(){if(!active||busy)return;busy=true;const run=++version;try{const body=await apiJson('/has-pbb-api/dashboard/qa-flight-schedule');if(run!==version)return;data=body;render();}catch(error){if(run!==version)return;$('qa-flight-status').textContent=error.message;if(error.status===401||error.status===403){data=null;$('qa-station-tabs').replaceChildren();$('qa-arrival-list').replaceChildren();$('qa-departure-list').replaceChildren();$('qa-arrival-count').textContent='';$('qa-departure-count').textContent='';}}finally{busy=false;}}
 nav.onclick=event=>{event.preventDefault();switchView(true);};$('qa-pbb-nav').onclick=event=>{event.preventDefault();switchView(false);};
 $('qa-station-tabs').onclick=event=>{const button=event.target.closest('[data-station]');if(!button||!data)return;station=button.dataset.station;render();};
 $('qa-station-tabs').onkeydown=event=>{const buttons=[...$('qa-station-tabs').querySelectorAll('[data-station]')],index=buttons.indexOf(document.activeElement);if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;buttons[next].click();buttons[next].focus();};
 requireServiceLogin(async()=>{try{const access=await apiJson('/has-pbb-api/dashboard/qa-access');canViewPbb=!!access.canView;canViewFlights=!!access.canViewFlightSchedule;nav.hidden=!canViewFlights;$('qa-pbb-nav').hidden=!canViewPbb;switchView(canViewFlights&&(location.hash==='#flight-schedule'||!canViewPbb),false);}catch(error){nav.hidden=true;$('qa-flight-status').textContent=error.message;}});
 window.addEventListener('hashchange',()=>switchView(location.hash==='#flight-schedule',false));window.addEventListener('pagehide',()=>{version++;});
})();
