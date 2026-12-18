(() => {
 // FIN: DA completion and HAS delays, Station → Account → Report. Green arc = completed DA rows; orange card = HAS delay.
 const $=id=>document.getElementById(id);
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 let data=null,station='',account='',report='',version=0;
 const base=()=>(window.MU_API_BASE||'https://has-station.com').replace(/\/$/,'');
 async function request(path){
  const user=firebase.auth().currentUser;if(!user)throw Object.assign(Error('Please sign in first.'),{status:401});
  const response=await fetch(base()+'/has-report-api'+path,{cache:'no-store',signal:AbortSignal.timeout(60000),headers:{...(window.workspaceHeaders?.()||{}),Authorization:'Bearer '+await user.getIdToken()}});
  const body=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(Error(body.error||'Unable to load FIN.'),{status:response.status});return body;
 }
 const currentMonth=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit'}).formatToParts(new Date()),get=t=>p.find(x=>x.type===t).value;return get('year')+'-'+get('month');};
 const reportId=r=>r.account+(r.part?'|'+r.part:'');
 function total(list){
  const rows=list.reduce((s,r)=>s+r.rows,0),complete=list.reduce((s,r)=>s+r.complete,0);
  return {rows,complete,completion:rows?Math.round(complete/rows*100):null,hasDelays:list.reduce((s,r)=>s+r.hasDelays,0)};
 }
 function ring(rate,key,label){
  const done=rate||0;
  return '<svg class="has-progress-ring" data-charge-percent="'+(rate===null?'':rate)+'" data-charge-key="'+esc(key)+'" viewBox="0 0 160 160" role="img" aria-label="'+esc(label)+'"><circle cx="80" cy="80" r="58" fill="none" stroke="#dbe8f5" stroke-width="13"/>'+(done?'<circle cx="80" cy="80" r="58" fill="none" stroke="#2fb344" stroke-width="13" stroke-linecap="round" pathLength="100" stroke-dasharray="'+done+' 100" transform="rotate(-90 80 80)"/>':'')+'<text x="80" y="89" text-anchor="middle" font-size="30" font-weight="700" fill="#205f9e">'+(rate===null?'—':rate+'%')+'</text></svg>';
 }
 function card(name,summary,attrs,key){
  const label=(summary.completion===null?'No DA rows yet':summary.completion+'% complete ('+summary.complete+'/'+summary.rows+' rows)')+(summary.hasDelays?' · HAS delay '+summary.hasDelays:'');
  return '<button type="button" class="has-qa-scope fin-card" '+attrs+' data-has-delay="'+Boolean(summary.hasDelays)+'" title="'+esc(name+' · '+label)+'"><strong>'+esc(name)+'</strong>'+ring(summary.completion,key,label)+(summary.hasDelays?'<span class="fin-delay-badge">HAS '+summary.hasDelays+'</span>':'<span class="fin-delay-badge is-empty">&nbsp;</span>')+'</button>';
 }
 function group(list,by){const map=new Map();for(const r of list){const k=by(r);if(!map.has(k))map.set(k,[]);map.get(k).push(r);}return map;}
 function delayList(list){
  const items=list.flatMap(r=>r.days.filter(d=>d.hasDelays).map(d=>({r,d}))).sort((a,b)=>a.d.date.localeCompare(b.d.date)||reportLabel(a.r).localeCompare(reportLabel(b.r)));
  const rows=items.map(({r,d})=>'<tr><td>'+esc(r.station)+'</td><td><button type="button" class="fin-link" data-open-report="'+esc(reportId(r))+'" data-open-station="'+esc(r.station)+'">'+esc(r.label)+'</button></td><td>'+esc(d.date)+'</td><td class="fin-num">'+d.hasDelays+'</td><td>'+(d.hasDelayFlights.length?d.hasDelayFlights.map(f=>'<span class="fin-flight">'+esc(f.flight||'—')+' <small>'+esc(f.codes.join(', '))+'</small></span>').join(''):'<small>Marked in HAS Delay</small>')+'</td></tr>').join('');
  return '<section class="has-panel fin-delays"><h2>HAS delays</h2><p class="fin-note">Delay codes 11–19 (passenger &amp; baggage) and 31 (aircraft documentation). One flight counts as 1.</p>'+(rows?'<div class="has-table-wrap"><table><thead><tr><th>Station</th><th>Account</th><th>Date</th><th>HAS delay</th><th>Flights · codes</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="has-empty-checklists">No HAS delay this month.</p>')+'</section>';
 }
 const reportLabel=r=>r.station+' '+r.label;
 const legend='<div class="coverage-legend"><span><i class="is-done fin-green"></i>DA completed</span><span><i class="fin-orange"></i>HAS delay</span></div>';
 function detail(r){
  const [y,m]=data.month.split('-').map(Number),monthName=new Date(Date.UTC(y,m-1,1)).toLocaleString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
  return '<section class="has-panel fin-detail"><div class="fin-detail-bar"><h2 class="fin-detail-title">'+esc(r.station+'/'+r.label)+' · '+esc(monthName)+' · Daily Flight Activity</h2><button type="button" class="primary fin-download" data-fin-download="'+esc(reportId(r))+'">Download Excel</button></div><div id="fin-da-table" class="fin-da-wrap"><p class="fin-note">Loading DA…</p></div></section>';
 }

 // Read-only copy of the DA sheet: missing required cells are outlined, HAS delay rows are orange.
 const DA_HEAD=['DATE','DAY','FLT#','A/C TYPE','STA','ATA','STD','ATD','Airborne','Delay Time / Code / Reason','PAX CNT','# flights','HAS Delay'];
 function daTable(body,days=body.days){
  const html=days.map((day,i)=>day.rows.map((row,j)=>'<tr class="'+(i%2?'is-band':'')+(row.hasDelay?' is-has-delay':'')+'">'+(j?'':'<td rowspan="'+day.rows.length+'" class="fin-num"><b>'+day.day+'</b></td><td rowspan="'+day.rows.length+'" class="fin-num"><b>'+esc(day.weekday)+'</b></td>')+[...'CDEFGHIJK'].map(c=>'<td class="'+(c==='J'?'fin-da-delay':'fin-num')+(row.missing.includes(c)?' is-missing':'')+'">'+esc(row.cells[c])+'</td>').join('')+(j?'':'<td rowspan="'+day.rows.length+'" class="fin-num">'+esc(day.flights)+'</td><td rowspan="'+day.rows.length+'" class="fin-num'+(Number(day.hasDelays)>0?' fin-delay-cell':'')+'">'+esc(day.hasDelays)+'</td>')+'</tr>').join('')).join('');
  // Month totals as on the DA sheet (# flights, HAS delays, OTP), shown above the header and below the last day.
  const t=body.totals,totals=t?'<tr class="fin-da-total"><td colspan="10"></td><th>Total</th><td class="fin-num">'+esc(t.flights)+'</td><td class="fin-num">'+esc(t.hasDelays)+'</td></tr><tr class="fin-da-total"><td colspan="10"></td><th>OTP</th><td class="fin-num">'+esc(t.otpFlights)+'</td><td class="fin-num">'+esc(t.otp)+'</td></tr>':'';
  return '<div class="has-table-wrap"><table class="fin-da"><thead>'+totals+'<tr>'+DA_HEAD.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+html+'</tbody>'+(totals?'<tfoot>'+totals+'</tfoot>':'')+'</table></div><p class="fin-note"><span class="fin-key is-missing"></span> required but empty · <span class="fin-key is-has"></span> HAS delay</p>';
 }

 // Summary boxes above the DA: aircraft types (days flown), total flights, days with a delay code, HAS delays. Boxes filter the days.
 let tableBody=null,tableFilter='';
 const hasCode=day=>day.rows.some(row=>(window.hasDelayCodes?.codesInText(row.cells.J)||[]).length>0||/\bDELAY\b/i.test(row.cells.J||''));
 const hasCount=day=>Math.max(Number(day.hasDelays)||0,day.rows.filter(row=>row.hasDelay).length);

 // Summary cards (style of the PBB overall statistics): ring + big number + metric line. Cards with a filter key are buttons.
 function miniRing(rate,color,key){
  const value=rate===null?'':Math.max(0,Math.min(100,rate));
  return '<svg class="fin-ring" data-charge-percent="'+value+'" data-charge-key="'+esc(key)+'" viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="58" fill="none" stroke="#dbe8f5" stroke-width="14"/>'+(value?'<circle cx="80" cy="80" r="58" fill="none" stroke="'+color+'" stroke-width="14" stroke-linecap="round" pathLength="100" stroke-dasharray="'+value+' 100" transform="rotate(-90 80 80)"/>':'')+'<text x="80" y="91" text-anchor="middle" font-size="32" font-weight="700" fill="#205f9e">'+(rate===null?'—':Math.round(value)+'%')+'</text></svg>';
 }
 function statCards(s,attr,active,key){
  const pct=(n,d)=>d?Math.round(n/d*100):null,plural=(n,w)=>n+' '+w+(n===1?'':'s');
  const card=(filter,ring,number,label,metricLabel,metric,note,extra='')=>(filter!==null?'<button type="button" '+attr+'="'+esc(filter)+'"':'<div')+' class="fin-card-stat'+extra+(filter!==null&&(active||'')===filter?' is-active':'')+'">'+ring+'<div class="fin-card-body"><strong>'+number+'</strong><span class="fin-card-label">'+label+'</span></div>'+(filter!==null?'</button>':'</div>');
  const maxType=Math.max(1,...s.types.map(([,n])=>n));
  const types='<div class="fin-card-stat fin-card-types"><div class="fin-card-body"><span class="fin-card-label">Aircraft type</span>'+(s.types.map(([type,n])=>'<button type="button" class="fin-type'+(active==='type:'+type?' is-active':'')+'" '+attr+'="'+esc('type:'+type)+'"><b>'+esc(type)+'</b><i><em style="width:'+Math.round(n/maxType*100)+'%"></em></i><span>'+n+' flt</span></button>').join('')||'<small>No flights yet</small>')+'</div></div>';
  return '<div class="fin-card-grid">'
   // Flights shows every day/account again, so any card switches straight to its own view.
   +card('',miniRing(s.completion,'#2fb344',key+'/done'),s.flights,'Flights','DA rows complete',s.complete+' / '+s.rows,'Ring: DA completion')
   +card('delay',miniRing(pct(s.codeFlights,s.flights),'#258be8',key+'/code'),s.codeFlights,'Delay code flights','Flights',s.codeFlights,'Click to filter')
   +card('has',miniRing(pct(s.hasTotal,s.flights),'#f47230',key+'/has'),s.hasTotal,'HAS delay flights',s.dayWord==='days'?'Days':'Account-days',s.hasDays,'Codes 11–19, 31 · click to filter',s.hasTotal?' is-has':'')
   +types+'</div>';
 }
 function summaryBoxes(body){
  const r=data.reports.find(x=>reportId(x)===report)||{complete:0,rows:0,completion:null},types=new Map();
  for(const day of body.days)for(const row of day.rows){const type=String(row.cells.D||'').trim();if(type&&row.cells.H)types.set(type,(types.get(type)||0)+1);}
  const s={types:[...types].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),flights:body.days.reduce((sum,day)=>sum+(Number(day.flights)||0),0),completion:r.completion,complete:r.complete,rows:r.rows,
   codeDays:body.days.filter(hasCode).length,codeFlights:body.days.reduce((sum,day)=>sum+day.rows.filter(row=>(window.hasDelayCodes?.codesInText(row.cells.J)||[]).length||/\bDELAY\b/i.test(row.cells.J||'')).length,0),
   dayCount:body.days.filter(day=>day.rows.some(row=>row.cells.F||row.cells.H)).length,hasTotal:body.days.reduce((sum,day)=>sum+hasCount(day),0),hasDays:body.days.filter(day=>hasCount(day)>0).length,dayWord:'days'};
  return statCards(s,'data-fin-filter',tableFilter,'report/'+report)+(tableFilter?'<p class="fin-note fin-filter-note">Showing '+esc(tableFilter==='delay'?'days with a delay code':tableFilter==='has'?'days with HAS delay':'days with '+tableFilter.slice(5))+' · <button type="button" class="fin-link" data-fin-filter="">Show all days</button></p>':'');
 }
 function stationBoxes(list){
  const types=new Map();for(const r of list)for(const d of r.days)for(const [type,n] of Object.entries(d.types||{}))types.set(type,(types.get(type)||0)+n);
  const t=total(list),s={types:[...types].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),flights:list.reduce((sum,r)=>sum+(r.flights||0),0),completion:t.completion,complete:t.complete,rows:t.rows,
   codeDays:list.reduce((sum,r)=>sum+r.days.filter(d=>d.delayFlights?.length).length,0),codeFlights:list.reduce((sum,r)=>sum+r.days.reduce((n,d)=>n+(d.delayFlights?.length||0),0),0),
   dayCount:list.reduce((sum,r)=>sum+r.days.filter(d=>d.rows).length,0),hasTotal:t.hasDelays,hasDays:list.reduce((sum,r)=>sum+r.days.filter(d=>d.hasDelays).length,0),dayWord:'account-days'};
  return statCards(s,'data-fin-station-filter',stationFilter,'station/'+station)+(stationFilter?'<p class="fin-note fin-filter-note">Showing accounts with '+esc(stationFilter==='delay'?'a delay code':stationFilter==='has'?'HAS delay':stationFilter.slice(5))+' · <button type="button" class="fin-link" data-fin-station-filter="">Show all accounts</button></p>':'');
 }
 function paintTable(){
  const target=$('fin-da-table');if(!target||!tableBody)return;
  const days=tableBody.days.filter(day=>!tableFilter||(tableFilter==='delay'?hasCode(day):tableFilter==='has'?hasCount(day)>0:day.rows.some(row=>row.cells.H&&String(row.cells.D||'').trim()===tableFilter.slice(5))));
  target.innerHTML=summaryBoxes(tableBody)+(days.length?daTable(tableBody,days):'<p class="has-empty-checklists">No days match.</p>');window.chargeDashboard?.(target);
 }
 async function loadTable(r){
  const run=version,query='?station='+encodeURIComponent(r.station)+'&account='+encodeURIComponent(r.account)+(r.part?'&part='+encodeURIComponent(r.part):'');
  try{const body=await request('/fin-report/'+data.month+query);if(run!==version||report!==reportId(r))return;tableBody=body;tableFilter='';paintTable();}
  catch(error){const target=$('fin-da-table');if(target)target.innerHTML='<p class="fin-note">'+esc(error.message)+'</p>';}
 }

 async function download(r,button){
  const user=firebase.auth().currentUser;if(!user)return;button.disabled=true;const label=button.textContent;button.textContent='Preparing…';
  try{
   const query='?station='+encodeURIComponent(r.station)+'&account='+encodeURIComponent(r.account)+(r.part?'&part='+encodeURIComponent(r.part):'');
   const response=await fetch(base()+'/has-report-api/fin-export/'+data.month+query,{cache:'no-store',signal:AbortSignal.timeout(120000),headers:{...(window.workspaceHeaders?.()||{}),Authorization:'Bearer '+await user.getIdToken()}});
   if(!response.ok){const body=await response.json().catch(()=>({}));throw Error(body.error||'Download failed.');}
   const name=(response.headers.get('content-disposition')||'').match(/filename="?([^";]+)"?/)?.[1]||'DA_'+r.station+'_'+r.account+(r.part?'_'+r.part:'')+'_'+data.month+'.xlsx';
   const url=URL.createObjectURL(await response.blob()),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }catch(error){$('fin-status').textContent=error.message;}
  finally{button.disabled=false;button.textContent=label;}
 }

 // Station level: the same boxes over all accounts (days up to today); they filter the account cards.
 let stationFilter='';
 const reportMatches=(r,filter)=>!filter||(filter==='delay'?r.days.some(d=>d.delayFlights?.length):filter==='has'?r.hasDelays>0:r.days.some(d=>(d.types||{})[filter.slice(5)]>0));
 function delayCodeList(list){
  const items=list.flatMap(r=>r.days.filter(d=>d.delayFlights?.length).map(d=>({r,d}))).sort((a,b)=>a.d.date.localeCompare(b.d.date)||a.r.label.localeCompare(b.r.label));
  const rows=items.map(({r,d})=>'<tr><td><button type="button" class="fin-link" data-open-report="'+esc(reportId(r))+'" data-open-station="'+esc(r.station)+'">'+esc(r.label)+'</button></td><td>'+esc(d.date)+'</td><td>'+d.delayFlights.map(f=>'<span class="fin-flight">'+esc(f.flight||'—')+' <small>'+esc(f.delay)+'</small></span>').join('')+'</td></tr>').join('');
  return '<section class="has-panel fin-delays"><h2>Delay codes</h2>'+(rows?'<div class="has-table-wrap"><table><thead><tr><th>Account</th><th>Date</th><th>Flights · delay</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="has-empty-checklists">No delay code this month.</p>')+'</section>';
 }
 function render(){
  const results=$('fin-results'),crumbs=[];if(!data)return;
  let reports=data.reports;
  if(station)reports=reports.filter(r=>r.station===station);
  if(account)reports=reports.filter(r=>r.account===account);
  const back=(label,target)=>'<button type="button" data-fin-back="'+target+'">← '+esc(label)+'</button>';
  if(station)crumbs.push(back('All stations','root'));
  if(account)crumbs.push(back('All accounts in '+station,'station'));
  if(report&&group(data.reports.filter(r=>r.station===station&&r.account===account),r=>reportId(r)).size>1)crumbs.push(back(account+' reports','account'));
  $('fin-breadcrumb').innerHTML=crumbs.join('');
  let html='';
  let open=null;if(report){const r=reports.find(x=>reportId(x)===report);html=r?detail(r):'<p>Report not found.</p>';reports=r?[r]:[];open=r;}
  else if(account){html='<section class="has-panel has-qa-overview"><h2>'+esc(station+' / '+account)+' · reports</h2>'+legend+'<div class="has-chart-grid has-qa-grid">'+reports.map(r=>card(r.part?r.label:r.account+' DA',r,'data-fin-report="'+esc(reportId(r))+'"','report/'+reportId(r))).join('')+'</div></section>';}
  else if(station){const boxes=stationBoxes(reports);reports=reports.filter(r=>reportMatches(r,stationFilter));const accounts=group(reports,r=>r.account);html='<section class="has-panel has-qa-overview"><h2>'+esc(station)+' · accounts</h2>'+boxes+legend+'<div class="has-chart-grid has-qa-grid">'+[...accounts].map(([name,list])=>card(name,total(list),'data-fin-account="'+esc(name)+'"','account/'+station+'/'+name)).join('')+'</div></section>';}
  else{const stations=group(reports,r=>r.station);html='<section class="has-panel has-qa-overview"><h2>Stations</h2>'+legend+'<div class="has-chart-grid has-qa-grid">'+([...stations].map(([name,list])=>card(name,total(list),'data-fin-station="'+esc(name)+'"','station/'+name)).join('')||'<p>No DA reports this month.</p>')+'</div></section>';}
  results.innerHTML=html+(station&&!account&&stationFilter==='delay'?delayCodeList(reports):delayList(reports));window.chargeDashboard?.(results);if(open)void loadTable(open);
 }
 async function load(){
  const run=++version,month=$('fin-month').value;$('fin-status').textContent='Loading DA for '+month+'…';
  try{const body=await request('/fin-overview/'+month);if(run!==version)return;data=body;$('fin-status').textContent='';render();}
  catch(error){if(run===version)$('fin-status').textContent=error.message;}
 }
 function step(delta){const [y,m]=$('fin-month').value.split('-').map(Number),d=new Date(Date.UTC(y,m-1+delta,1));$('fin-month').value=d.toISOString().slice(0,7);report='';void load();}
 document.addEventListener('click',event=>{
  const sf=event.target.closest('[data-fin-station-filter]');if(sf&&data){stationFilter=stationFilter===sf.dataset.finStationFilter?'':sf.dataset.finStationFilter;render();return;}
  const filter=event.target.closest('[data-fin-filter]');if(filter){tableFilter=tableFilter===filter.dataset.finFilter?'':filter.dataset.finFilter;paintTable();return;}
  const dl=event.target.closest('[data-fin-download]');if(dl&&data){const r=data.reports.find(x=>reportId(x)===dl.dataset.finDownload);if(r)void download(r,dl);return;}
  const target=event.target.closest('[data-fin-station],[data-fin-account],[data-fin-report],[data-fin-back],[data-open-report],[data-month-step]');if(!target||!data)return;
  if(target.dataset.monthStep){step(Number(target.dataset.monthStep));return;}
  if(target.dataset.finStation){station=target.dataset.finStation;account='';report='';stationFilter='';}
  else if(target.dataset.finAccount){account=target.dataset.finAccount;report='';const list=data.reports.filter(r=>r.station===station&&r.account===account);if(list.length===1)report=reportId(list[0]);}
  else if(target.dataset.finReport)report=target.dataset.finReport;
  else if(target.dataset.openReport){station=target.dataset.openStation;report=target.dataset.openReport;account=report.split('|')[0];}
  else if(target.dataset.finBack==='root'){station='';account='';report='';stationFilter='';}
  else if(target.dataset.finBack==='station'){account='';report='';}
  else if(target.dataset.finBack==='account')report='';
  render();window.scrollTo({top:0,behavior:'smooth'});
 });
 function start(){
  $('fin-month').value=currentMonth();$('fin-month').addEventListener('change',()=>{report='';void load();});
  if(!window.firebase?.apps?.length){$('fin-status').textContent='Sign-in is unavailable.';return;}
  firebase.auth().onAuthStateChanged(async user=>{
   $('fin-panel').hidden=true;data=null;
   if(!user){location.replace('/has-login.html?next=/fin');return;}
   try{const access=await request('/fin-access');if(!access.canAccess){$('fin-status').textContent='FIN is not available for this account.';return;}$('fin-panel').hidden=false;await load();}
   catch(error){$('fin-status').textContent=error.message;}
  });
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
