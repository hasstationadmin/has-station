(() => {
 const $=id=>document.getElementById(id),nav=$('qa-flight-nav'),embedded=!!$('qa-flight-view')?.hasAttribute('data-home-qa-schedule');if(!nav&&!embedded)return;
 let homeUser=null,homeVersion=0,homeKey='';
 const requestHeaders=()=>embedded?homeUser.getIdToken().then(token=>({Authorization:'Bearer '+token,...(window.workspaceHeaders?.()||{})})):authHeaders();
 const apiBase=()=>embedded?(window.MU_API_BASE||location.origin).replace(/\/$/,''):resolveApiBase();
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const days=['M','T','W','TH','F','SA','SU'],fullDays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
 let active=false,station='',airline='',data=null,version=0,controller=null,retryTimer=null,stopped=false,connecting=false,retryDelay=1000,canViewPbb=true,canViewFlights=false;
 function switchView(flights,updateURL=true){
  if(embedded){active=flights&&canViewFlights;$('qa-flight-view').hidden=!active;if(active&&data)render();return;}
  active=flights&&canViewFlights;$('qa-flight-view').hidden=!active;$('qa-pbb-view').hidden=active;
  for(const [node,selected] of [[nav,active],[$('qa-pbb-nav'),!active]]){node.classList.toggle('is-active',selected);if(selected)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');}
  if(!active&&!canViewPbb)$('qa-pbb-view').hidden=true;
  if(updateURL)history.replaceState(null,'',active?'/QA#flight-schedule':'/QA');
  document.title=active?'QA · Flight Schedule':'QA · PBB';
  if(active&&data)render();
  document.body.classList.remove('sidebar-open');const menu=document.querySelector('.menu-toggle');menu?.setAttribute('aria-expanded','false');document.querySelector('.sidebar-scrim').hidden=true;
 }
 function card(flight){return `<article class="qa-flight-card" data-has-time="${Boolean(flight.time)}"><time class="qa-flight-time" aria-label="${flight.type==='arrival'?'STA':'STD'} ${esc(flight.time||'not configured')}">${esc(flight.time||'—')}</time><div class="qa-flight-info"><span class="qa-flight-mini ${flight.type}" aria-hidden="true"></span><strong>${esc(flight.flightNo)}</strong></div><span class="qa-flight-airline"><span class="qa-flight-account">${esc(flight.account)}</span></span><span class="qa-flight-type" aria-label="Aircraft type" title="${esc(flight.aircraftType||'Aircraft type not configured')}">${esc(flight.aircraftType||'—')}</span><div class="qa-flight-days" aria-label="Operating days">${days.map((day,i)=>`<span class="${flight.days.includes(i+1)?'is-on':''}" title="${fullDays[i]}${flight.days.includes(i+1)?' · Operates':' · No flight'}" aria-label="${fullDays[i]}${flight.days.includes(i+1)?', operates':', no flight'}">${day}</span>`).join('')}</div></article>`;}

 let refreshing=false,refreshMessage='';
 const refreshButton=document.createElement('button');refreshButton.type='button';refreshButton.id='qa-flight-refresh';refreshButton.textContent='Update A/C · STA / STD';refreshButton.hidden=true;refreshButton.className='btn';refreshButton.title='Look up public schedules for the selected station and airline';$('qa-airline-filter').parentElement.parentElement.appendChild(refreshButton);
 function refreshStatus(){refreshButton.disabled=refreshing;refreshButton.textContent=refreshing?'Updating…':'Update A/C · STA / STD';refreshButton.hidden=!data?.refreshAccounts?.some(a=>a.station===station&&(!airline||a.account===airline));}
 refreshButton.onclick=async()=>{
  if(refreshing||!data)return;refreshing=true;refreshMessage='Checking public flight schedules…';const scope={station,account:airline},run=homeVersion;
  const url=apiBase()+'/has-pbb-api/dashboard/'+(embedded?'home-flight-schedule':'qa-flight-schedule')+'/refresh';
  try{
   render();const response=await fetch(url,{method:'POST',headers:{...await requestHeaders(),'Content-Type':'application/json'},body:JSON.stringify(scope)});let job=await response.json();if(!response.ok)throw Error(job.error||'Update could not be started.');
   while(job.state==='running'){
    refreshMessage=`Checking ${scope.station}${scope.account?' / '+scope.account:''}: ${job.completed} / ${job.total}`;if(data)render();
    await new Promise(resolve=>setTimeout(resolve,1500));if(stopped||run!==homeVersion)return;
    const result=await fetch(url+'/'+encodeURIComponent(job.id)+'?'+new URLSearchParams(scope),{headers:await requestHeaders(),cache:'no-store'});job=await result.json();if(!result.ok)throw Error(job.error||'Could not check update progress.');
   }
   if(job.state!=='complete')throw Error(job.error||'Update could not be saved.');
   refreshMessage=`${scope.station}${scope.account?' / '+scope.account:''} · Updated ${job.updated}; unchanged ${job.unchanged}; unavailable ${job.failed}; skipped ${job.conflicts}. Source: FlightStats.`;
   const responseData=await fetch(url.replace(/\/refresh$/,''),{headers:await requestHeaders(),cache:'no-store'});if(responseData.ok)data=await responseData.json();
  }catch(error){refreshMessage=error.message;}finally{refreshing=false;if(run===homeVersion&&data)render();}
 };

 function render(){
  const preferred=['LAX','SFO','JFK','DFW'];const rank=name=>{const index=preferred.indexOf(name);return index<0?preferred.length:index;};const stations=[...data.stations].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b));if(!stations.includes(station))station=stations[0]||'';
  const tabs=$('qa-station-tabs');
  if(tabs.dataset.stations!==JSON.stringify(stations)){tabs.dataset.stations=JSON.stringify(stations);tabs.innerHTML=stations.map((name,i)=>`<button type="button" role="tab" id="qa-station-${i}" aria-controls="qa-station-panel" data-station="${esc(name)}">${esc(name)}</button>`).join('');}
  for(const button of tabs.querySelectorAll('[data-station]')){const chosen=button.dataset.station===station;button.setAttribute('aria-selected',String(chosen));button.tabIndex=chosen?0:-1;if(chosen)$('qa-station-panel').setAttribute('aria-labelledby',button.id);}
  const accounts=[...new Set(data.flights.filter(f=>f.station===station).map(f=>f.account))].sort();
  if(!accounts.includes(airline))airline='';
  const filter=$('qa-airline-filter');if(filter.dataset.accounts!==JSON.stringify(accounts)){filter.dataset.accounts=JSON.stringify(accounts);filter.innerHTML='<option value="">All</option>'+accounts.map(account=>`<option value="${esc(account)}">${esc(account)}</option>`).join('');}filter.value=airline;
  const unconfigured=(data.unconfigured||[]).filter(scope=>scope.station===station),codes=$('qa-unconfigured');codes.hidden=!unconfigured.length;codes.innerHTML=unconfigured.length?'<span>Not configured</span>'+unconfigured.map(scope=>`<span class="qa-airline-code">${esc(scope.account)}</span>`).join(''):'';
  for(const type of ['arrival','departure']){const flights=data.flights.filter(f=>f.station===station&&f.type===type&&(!airline||f.account===airline)).sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')||a.flightNo.localeCompare(b.flightNo));$('qa-'+type+'-count').textContent=String(flights.length);$('qa-'+type+'-list').innerHTML=flights.map(card).join('')||`<p class="qa-flight-empty">No ${type} flights configured${station?' for '+esc(station):''}.</p>`;}
  refreshStatus();$('qa-flight-status').textContent=refreshMessage||(stations.length?`${station} · Synced with Flight Configuration`:'No flight schedules available within your permitted accounts.');
 }
 function clearSchedule(){data=null;refreshMessage='';refreshButton.hidden=true;$('qa-unconfigured').replaceChildren();$('qa-unconfigured').hidden=true;$('qa-airline-filter').innerHTML='<option value="">All</option>';delete $('qa-airline-filter').dataset.accounts;$('qa-station-tabs').replaceChildren();delete $('qa-station-tabs').dataset.stations;for(const type of ['arrival','departure']){$('qa-'+type+'-list').replaceChildren();$('qa-'+type+'-count').textContent='';}}
 async function connect(){
  if(stopped||connecting||!canViewFlights)return;connecting=true;const run=++version;controller=new AbortController();
  try{
   const response=await fetch(apiBase()+'/has-pbb-api/dashboard/'+(embedded?'home-flight-schedule':'qa-flight-schedule')+'/events',{headers:await requestHeaders(),signal:controller.signal,cache:'no-store'});
   if(!response.ok){if(response.status===401||response.status===403){clearSchedule();canViewFlights=false;if(nav)nav.hidden=true;$('qa-flight-status').textContent='Flight Schedule access is unavailable.';return;}throw Error('Background connection unavailable.');}
   const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';retryDelay=1000;
   while(!stopped&&run===version){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true}).replace(/\r/g,'');let end;
    while((end=buffer.indexOf('\n\n'))>=0){const frame=buffer.slice(0,end);buffer=buffer.slice(end+2);const event=frame.split('\n').find(line=>line.startsWith('event:'))?.slice(6).trim();const payload=frame.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trim()).join('\n');
     if(event==='access-revoked'){clearSchedule();canViewFlights=false;if(nav)nav.hidden=true;$('qa-flight-status').textContent='Flight Schedule permission was removed.';controller.abort();return;}
     if(event==='schedule'&&payload){data=JSON.parse(payload);render();}
    }
   }
  }catch(error){if(stopped||error.name==='AbortError')return;if(!data)$('qa-flight-status').textContent='Connecting to the saved flight schedule…';}
  finally{connecting=false;if(!stopped&&canViewFlights&&run!==version){connect();}if(!stopped&&canViewFlights&&run===version){retryTimer=setTimeout(connect,retryDelay);retryDelay=Math.min(retryDelay*2,30000);}}
 }

 if(nav)nav.onclick=event=>{event.preventDefault();switchView(true);};if($('qa-pbb-nav'))$('qa-pbb-nav').onclick=event=>{event.preventDefault();switchView(false);};
 $('qa-station-tabs').onclick=event=>{const button=event.target.closest('[data-station]');if(!button||!data)return;station=button.dataset.station;render();};
 $('qa-airline-filter').onchange=()=>{airline=$('qa-airline-filter').value;if(data)render();};
 $('qa-station-tabs').onkeydown=event=>{const buttons=[...$('qa-station-tabs').querySelectorAll('[data-station]')],index=buttons.indexOf(document.activeElement);if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;buttons[next].click();buttons[next].focus();};
 if(embedded){
  async function showHome(detail=window.workspaceProfile){
   const profile=window.hasPreviewProfile||detail?.profile,user=detail?.user;
   const role=String(profile?.position||'').trim().toLowerCase();
   const manager=['regional manager','general manager','interim general manager'].includes(role);
   const allowed=manager||role==='quality assurance manager & project coordinator';
   const eyebrow=$('qa-flight-view').querySelector('.eyebrow');if(eyebrow)eyebrow.textContent=manager?'STATION OPERATIONS':'QUALITY ASSURANCE';
   const key=JSON.stringify([user?.uid,detail?.profile?.id,role,window.workspaceHeaders?.()]);
   if(key===homeKey)return;homeKey=key;const run=++homeVersion;homeUser=user;
   stopped=true;version++;clearTimeout(retryTimer);controller?.abort();canViewFlights=false;clearSchedule();switchView(false);
   if(!user||!allowed)return;
   try{
    const response=await fetch(apiBase()+'/has-pbb-api/dashboard/qa-access',{headers:await requestHeaders(),cache:'no-store'});
    if(run!==homeVersion)return;if(!response.ok)return;const access=await response.json();if(run!==homeVersion)return;
    canViewFlights=access.canViewHomeFlightSchedule===true;stopped=false;switchView(true);
    if(canViewFlights){$('qa-flight-status').textContent='Loading flight schedule…';connect();}
   }catch{if(run===homeVersion)$('qa-flight-status').textContent='Flight Schedule could not be loaded. Refresh to retry.';homeKey='';}
  }
  window.addEventListener('workspace-profile',event=>void showHome(event.detail));
  window.addEventListener('has-preview-profile',()=>void showHome());
  window.addEventListener('workspace-account-ready',()=>void showHome());
  void showHome();
 }else{
  requireServiceLogin(async()=>{try{const access=await apiJson('/has-pbb-api/dashboard/qa-access');canViewPbb=!!access.canView;canViewFlights=!!access.canViewFlightSchedule;nav.hidden=!canViewFlights;$('qa-pbb-nav').hidden=!canViewPbb;if(canViewFlights)connect();switchView(canViewFlights&&(location.hash==='#flight-schedule'||!canViewPbb),false);}catch(error){nav.hidden=true;$('qa-flight-status').textContent=error.message;}});
  window.addEventListener('hashchange',()=>switchView(location.hash==='#flight-schedule',false));
 }
 window.addEventListener('pagehide',()=>{stopped=true;version++;clearTimeout(retryTimer);controller?.abort();});window.addEventListener('pageshow',event=>{if(event.persisted){stopped=false;connect();}});
})();
