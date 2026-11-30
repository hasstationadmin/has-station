(()=>{
 const content=document.querySelector('#uniform-content'),picker=document.querySelector('.request-type-picker'),legacy=document.querySelector('#uniform-requests').closest('section');
 const tabs=document.createElement('nav');tabs.className='request-dashboard-tabs request-inbox-tabs';tabs.setAttribute('aria-label','Requests');
 tabs.innerHTML=[['new','New request','＋'],['pending','Pending approvals','!'],['mine','My requests','▤'],['approved','My approvals','✓']].map(([key,label,icon])=>`<button type="button" data-request-tab="${key}" aria-pressed="${key==='new'}"><span class="request-tab-icon"><img src="${document.body.classList.contains('workspace-glass')?'/assets/home-icon-'+({new:'request-v3',pending:'calendar-v2',mine:'report-v2',approved:'sign-v2'}[key])+'.webp':'/assets/request/'+key+'-glossy-v1.webp'}" alt="" width="64" height="64"></span><strong>${label}</strong>${['pending','mine'].includes(key)?'<span class="request-alert request-card-alert" hidden aria-label="Requests awaiting your review">!</span>':''}<small data-count="${key}">${key==='new'?'Request New Access':'Loading…'}</small></button>`).join('');
 content.before(tabs);document.querySelector('.my-approvals-entry')?.remove();
 const origin=document.createComment('request content home');content.before(origin);
 const dialog=document.createElement('dialog');dialog.className='request-manager uniform-shell';dialog.setAttribute('aria-label','Requests');dialog.innerHTML='<aside class="request-manager-sidebar"><nav class="request-manager-views" aria-label="Request categories"></nav><div class="request-manager-list"></div></aside><section class="request-manager-detail"><button type="button" class="request-manager-close" aria-label="Close requests">×</button><p class="request-manager-empty">Select a request to review its details.</p><div class="request-manager-detail-body"></div></section>';document.body.append(dialog);dialog.append(dialog.querySelector('.request-manager-close'));
 const panel=document.createElement('section');panel.className='request-dashboard-list request-mailbox';panel.hidden=true;dialog.querySelector('.request-manager-list').append(panel);
 const viewNames={pending:'Pending approvals',mine:'My requests',approved:'My approvals',all:'All requests'};
 dialog.querySelector('.request-manager-views').innerHTML=Object.entries(viewNames).map(([key,label])=>'<button type="button" data-request-view="'+key+'">'+label+'</button>').join('');
 dialog.querySelectorAll('[data-request-view]').forEach(button=>button.onclick=()=>choose(button.dataset.requestView));dialog.querySelector('.request-manager-close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{if(active!=='new')choose('new');});
 const viewFilters={approved:{query:'',account:'',expanded:new Set()},all:{query:'',account:'',expanded:new Set()}};
 const requestScope=({kind,r})=>{const source=kind==='new-access'?r.fields:r.employee;return {station:String(source?.station||r.employee?.station||'').trim().toUpperCase(),account:String(source?.account||r.employee?.account||'').trim().toUpperCase()};};
 const scopeKey=entry=>JSON.stringify(Object.values(requestScope(entry)));
 const scopeLabel=entry=>Object.values(requestScope(entry)).filter(Boolean).join(' / ')||'Account unavailable';
 let active='new',data=window.RequestInbox?.data,openedLink=false,selectedKey=null;
 const mobile=matchMedia('(max-width:760px)'),sidebar=dialog.querySelector('.request-manager-sidebar'),detail=dialog.querySelector('.request-manager-detail'),detailBody=dialog.querySelector('.request-manager-detail-body');let detailOpen=false;
 const caption=document.createElement('h2');caption.className='request-manager-list-caption';caption.textContent='Case List';sidebar.prepend(caption);
 const detailToolbar=document.createElement('header');detailToolbar.className='request-manager-detail-toolbar';detailToolbar.innerHTML='<button type="button" class="request-manager-back" aria-label="Back to case list"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg><span>Case List</span></button><strong>Case details</strong><button type="button" class="request-manager-case-close" aria-label="Close case details">×</button>';detail.prepend(detailToolbar);
 function updatePanels(){dialog.classList.toggle('case-detail-open',mobile.matches&&detailOpen);sidebar.inert=mobile.matches&&detailOpen;detail.inert=mobile.matches&&!detailOpen;dialog.querySelector('.request-manager-close').hidden=mobile.matches&&detailOpen;}
 function showDetail(){detailOpen=true;updatePanels();}
 function closeDetail(){detailOpen=false;updatePanels();const selected=panel.querySelector('[data-request-key="'+CSS.escape(selectedKey||'')+'"] button');selected?.focus({preventScroll:true});}
 detailToolbar.querySelector('.request-manager-back').onclick=closeDetail;detailToolbar.querySelector('.request-manager-case-close').onclick=closeDetail;
 dialog.addEventListener('cancel',event=>{if(mobile.matches&&detailOpen){event.preventDefault();closeDetail();}});
 mobile.addEventListener('change',()=>{detailOpen=Boolean(selectedKey&&!content.hidden);updatePanels();if(!mobile.matches&&active!=='new')draw();});updatePanels();

 function clearDetail(){legacy.hidden=true;content.querySelectorAll('.incident-report,.expense-report,.terrific-report,.new-access-report,.account-recovery-report').forEach(h=>h.hidden=true);document.querySelector('#uniform-new-request').hidden=true;}
 function choose(key){active=key;selectedKey=null;detailOpen=false;updatePanels();clearDetail();tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.requestTab===key)));dialog.querySelectorAll('[data-request-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.requestView===key)));picker.hidden=key!=='new';content.hidden=key!=='new';panel.hidden=key==='new';dialog.querySelector('.request-manager-empty').hidden=false;if(key==='new'){origin.after(content);if(dialog.open)dialog.close();document.querySelector('#request-type').value='';window.dispatchEvent(new Event('start-new-request'));}else{dialog.querySelector('.request-manager-detail-body').append(content);if(!dialog.open)dialog.showModal();}draw();}
 function openRecord(kind,r){const key=kind+':'+r.id;showDetail();if(selectedKey===key&&!content.hidden)return;selectedKey=key;const group=panel.querySelector('[data-request-key="'+CSS.escape(key)+'"]')?.closest('.request-account-group');if(group)group.open=true;detailBody.scrollTop=0;clearDetail();content.hidden=false;picker.hidden=true;dialog.querySelector('.request-manager-empty').hidden=true;panel.querySelectorAll('[data-request-key]').forEach(row=>{const selected=row.dataset.requestKey===key;row.classList.toggle('is-selected',selected);row.querySelector('button')?.setAttribute('aria-current',String(selected));});if(kind==='uniform'){legacy.hidden=false;window.dispatchEvent(new CustomEvent('open-uniform-request',{detail:r.id}));}else window.dispatchEvent(new CustomEvent('open-report-request',{detail:{kind,id:r.id}}));}
 function draw(){
  if(!data)return;
  const employeeId=data.profileId,rows=data.rows;
  const canManage=data.groups.some(group=>group.canManageRequests);dialog.querySelector('[data-request-view=all]').hidden=!canManage;
  const sets={all:canManage?rows:[],pending:rows.filter(({r})=>r.canReview),mine:rows.filter(({r})=>r.employee?.id===employeeId),approved:rows.filter(({r})=>(r.approvals||[]).some(a=>a.employeeId===employeeId&&a.action==='approve')||(r.history||[]).some(h=>h.approvals?.some(a=>a.employeeId===employeeId&&a.action==='approve')))};
  for(const key of ['pending','mine','approved'])tabs.querySelector(`[data-count="${key}"]`).textContent=sets[key].length+(key==='pending'?' awaiting review':' requests');
  for(const key of ['pending','mine']){const count=key==='pending'?sets.pending.length:sets.mine.filter(({r})=>r.needsRevision||r.canComplete).length,alert=tabs.querySelector('[data-request-tab='+key+'] .request-card-alert');alert.hidden=!count;alert.setAttribute('aria-label',count+(key==='pending'?' requests awaiting your review':' requests requiring your action'));}
  if(active==='new')return;panel.replaceChildren();const heading=document.createElement('div');heading.className='profile-panel-title';const h=document.createElement('h2');h.textContent=viewNames[active];const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Refresh';refresh.onclick=()=>window.RequestInbox.load().catch(()=>{});heading.append(h,refresh);panel.append(heading);
  const errors=data.groups.filter(g=>g.error);if(errors.length){const p=document.createElement('p');p.setAttribute('role','alert');p.textContent='Unable to load: '+errors.map(g=>g.name).join(', ')+'. Use Refresh to retry.';panel.append(p);}
  panel.classList.add('request-mailbox');
  const grouped=Object.hasOwn(viewFilters,active),filter=grouped?viewFilters[active]:null;
  const search=document.createElement('input');search.type='search';search.className='request-mailbox-search';search.placeholder='Search requests';search.setAttribute('aria-label','Search requests');search.value=filter?.query||'';panel.append(search);
  const list=document.createElement('div');list.className='request-mailbox-messages';panel.append(list);
  const subjects={'account-recovery':'Account Recovery Request','new-access':'Request New Access',uniform:'Uniform replacement',incident:'Incident Investigation',expense:'Expense report',terrific:'Terrific Ten'};
  const ordered=[...sets[active]].sort((a,b)=>String(b.r.updatedAt||b.r.submittedAt||'').localeCompare(String(a.r.updatedAt||a.r.submittedAt||'')));
  const groups=new Map();let accountPicker;
  if(grouped){
   const label=document.createElement('label');label.className='request-account-filter';label.textContent='Station / Account';
   accountPicker=document.createElement('select');accountPicker.setAttribute('aria-label','Filter requests by station and account');
   const all=document.createElement('option');all.value='';all.textContent='All accounts';accountPicker.append(all);
   for(const entry of ordered){const key=scopeKey(entry);if(!groups.has(key))groups.set(key,{label:scopeLabel(entry),entries:[]});groups.get(key).entries.push(entry);}
   const sorted=[...groups.entries()].sort((a,b)=>a[1].label.localeCompare(b[1].label));
   if(filter.account&&!groups.has(filter.account))filter.account='';
   for(const [key,group] of sorted){
    const option=document.createElement('option');option.value=key;option.textContent=group.label+' ('+group.entries.length+')';accountPicker.append(option);
    const section=document.createElement('details');section.className='request-account-group';section.dataset.accountKey=key;section.open=filter.expanded.has(key)||filter.account===key||!!filter.query;
    const heading=document.createElement('summary'),name=document.createElement('strong'),count=document.createElement('span');name.textContent=group.label;count.className='request-account-count';count.textContent=group.entries.length;heading.append(name,count);section.append(heading);
    const records=document.createElement('div');records.className='request-account-records';section.append(records);list.append(section);Object.assign(group,{section,count,records});
    section.addEventListener('toggle',()=>{if(!filter.query&&!filter.account){if(section.open)filter.expanded.add(key);else filter.expanded.delete(key);}});
   }
   accountPicker.value=filter.account;label.append(accountPicker);search.before(label);
  }
  for(const {kind,r} of ordered){
   const row=document.createElement('article');row.className='request-summary-item request-message';row.dataset.requestKey=kind+':'+r.id;row.classList.toggle('is-selected',row.dataset.requestKey===selectedKey);
   const header=document.createElement('header');header.className='request-message-header';
   const person=document.createElement('div');person.innerHTML=RequestVisuals.person(r.employee);header.append(person);
   const at=r.updatedAt||r.submittedAt||r.createdAt;
   if(at&&!Number.isNaN(Date.parse(at))){const date=document.createElement('time');date.dateTime=at;date.textContent=new Date(at).toLocaleString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' PT';header.append(date);}
   const badge=document.createElement('span');badge.className='request-message-state';badge.dataset.state=r.needsRevision?'revision':r.status;
   badge.textContent=r.closure?'Case closed':r.needsRevision?'Needs revision':r.canComplete?'Complete request':({pending:'Pending',approved:'Approved',completed:'Completed',rejected:'Rejected',draft:'Draft'}[r.status]||r.status);header.append(badge);
   const button=document.createElement('button');button.type='button';button.className='request-summary-row request-message-open';
   const copy=document.createElement('span'),title=document.createElement('strong'),preview=document.createElement('small');title.textContent=subjects[kind]||'Request';
   const scope=scopeLabel({kind,r}),detail=r.fields?.name||r.fields?.summary||r.reason||r.reference||'';
   preview.textContent=[scope,detail].filter(Boolean).join(' · ');copy.append(title,preview);button.append(copy);
   const arrow=document.createElement('span');arrow.className='request-message-arrow';arrow.textContent='→';arrow.setAttribute('aria-hidden','true');button.append(arrow);button.setAttribute('aria-current',String(row.dataset.requestKey===selectedKey));button.setAttribute('aria-label','Open '+title.textContent+' from '+(r.employee?.nickname||r.employee?.name||'employee'));button.onclick=()=>openRecord(kind,r);
   row.append(header,button);row.onclick=event=>{if(!event.target.closest('button'))openRecord(kind,r);};(grouped?groups.get(scopeKey({kind,r})).records:list).append(row);
  }
  const noMatches=document.createElement('p');noMatches.className='request-filter-empty';noMatches.setAttribute('role','status');noMatches.textContent='No requests match this account or search.';noMatches.hidden=true;panel.append(noMatches);
  function applyFilters(){
   const query=search.value.trim().toLowerCase();if(filter){filter.query=search.value;filter.account=accountPicker.value;}
   let matches=0;
   if(grouped)for(const [key,group] of groups){
    const inAccount=!filter.account||filter.account===key;let count=0;
    for(const row of group.records.children){row.hidden=!inAccount||!row.textContent.toLowerCase().includes(query);if(!row.hidden)count++;}
    group.section.hidden=!count;group.count.textContent=count;matches+=count;
    group.section.open=!!query||!!filter.account||filter.expanded.has(key);
   }else for(const row of list.children){row.hidden=!row.textContent.toLowerCase().includes(query);if(!row.hidden)matches++;}
   noMatches.hidden=matches>0||ordered.length===0;
  }
  search.oninput=applyFilters;if(accountPicker)accountPicker.onchange=applyFilters;applyFilters();
  if(selectedKey&&!rows.some(({kind,r})=>kind+':'+r.id===selectedKey)){selectedKey=null;clearDetail();content.hidden=true;dialog.querySelector('.request-manager-empty').hidden=false;if(mobile.matches)closeDetail();}
  if(!selectedKey&&ordered.length&&!mobile.matches)openRecord(ordered[0].kind,ordered[0].r);
  if(!sets[active].length&&!errors.length){const p=document.createElement('p');p.textContent={pending:'No requests awaiting your review.',mine:'No requests yet.',approved:'No requests approved by you yet.',all:'No requests yet.'}[active];panel.append(p);}
 }
 tabs.querySelectorAll('button').forEach(b=>b.onclick=()=>choose(b.dataset.requestTab));if(new URLSearchParams(location.search).get('view')==='mine')choose('mine');
 // Wait for all deferred request renderers before dispatching a linked case.
 const renderersReady=document.readyState==='loading'?new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true})):Promise.resolve();
 let inboxVersion=0;
 async function receiveInbox(next){
  const version=++inboxVersion;data=next;
  if(!data){panel.replaceChildren();clearDetail();content.hidden=true;dialog.querySelector('.request-manager-empty').hidden=false;return;}
  const profile=await window.requestProfileReady.catch(()=>null);
  await renderersReady;
  if(version!==inboxVersion)return;
  data.profileId=profile?.id||data.groups.map(group=>group.rows?.find(row=>row.viewerId)?.viewerId).find(Boolean);
  draw();
  const requested=new URLSearchParams(location.search).get('request');
  if(requested&&!openedLink){
   const match=data.rows.find(({r})=>r.id===requested);
   if(match){
    openedLink=true;
    const canManage=data.groups.some(group=>group.canManageRequests);
    choose(match.r.canReview?'pending':match.r.employee?.id===data.profileId?'mine':canManage?'all':'approved');
    openRecord(match.kind,match.r);
   }
  }
 }
 window.addEventListener('request-inbox-updated',event=>{void receiveInbox(event.detail);});
 legacy.querySelector('.profile-panel-title').hidden=true;legacy.hidden=true;
 if(data)void receiveInbox(data);
})();
