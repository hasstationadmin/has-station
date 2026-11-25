(()=>{
 const picker=document.getElementById('request-type');if(!picker)return;
 const host=document.createElement('section');host.className='profile-panel personal-panel new-access-report';host.hidden=true;document.getElementById('uniform-content').append(host);
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const label=r=>r.needsRevision?'Returned for revision':r.status==='approved'?'Approved':({pending:!r.profileReview?'Awaiting employee profile review':r.reviewer?'Awaiting '+(r.reviewer.nickname||r.reviewer.name)+' approval':'Awaiting System Admin approval',completed:'Completed',rejected:'Rejected'}[r.status]||r.status);
 let data,selected,busy=false,requestId=crypto.randomUUID(),generation=0,selectionRun=0;
 const accessOnly=document.body.hasAttribute('data-access-only');
 const reviewPasswords=new Map();
 function initialPassword(id){if(!reviewPasswords.has(id)){const bytes=crypto.getRandomValues(new Uint8Array(24));reviewPasswords.set(id,'Aa1!'+Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join(''));}return reviewPasswords.get(id);}
 const requestedTitles=['Duty Manager','Senior Supervisor','Supervisor','Lead','Agent'];
 async function api(path='',body){
  const user=firebase.auth().currentUser;if(!user)throw Error('Sign in required.');
  const response=await fetch((window.MU_API_BASE||'https://has-station.com').replace(/\/$/,'')+'/new-access-api'+path,{method:body?'POST':'GET',cache:'no-store',signal:AbortSignal.timeout(30000),headers:{...(window.workspaceHeaders?.()||{}),Authorization:'Bearer '+await user.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(firebase.auth().currentUser!==user)throw Error('Your sign-in changed. Reload the page.');
  const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error||'Unable to load access requests.'),{code:result.code});return result;
 }
 function updateType(){
  if(accessOnly){picker.replaceChildren(new Option('Request New Access','new-access'));picker.value='new-access';host.hidden=false;if(data){if(data.canCreate)draw();else host.innerHTML='<div class="profile-panel-title"><h2>Request New Access</h2></div><p class="info-note">Your Main Account Business Manager can submit this request. Use the tabs above to review your requests and approvals.</p>';}return;}

  let option=picker.querySelector('[value="new-access"]');
  if(data?.canCreate&&!option){option=new Option('Request New Access','new-access');picker.add(option,picker.querySelector('[value="uniform"]'));}
  if(!data?.canCreate&&option){if(picker.value==='new-access')picker.value='';option.remove();}
 }
 function progress(r,e){
  const profileReview=r?.profileReview;
  const profilePending=r?.status==='pending'&&!profileReview;
  const history=r?.history||[],submitted=history.findLast(h=>h.action==='submit'),reviewed=r?.approvals?.at(-1),completed=history.findLast(h=>h.action==='complete');
  const audit=h=>h?`<dl class="oa-node-audit"><div><dt>Processed at</dt><dd>${esc(new Date(h.at).toLocaleString('en-US',{timeZone:'America/Los_Angeles'}))} PT</dd></div><div><dt>Action</dt><dd>${esc(h.action==='return'?'Returned for revision':h.action==='review-profile'?'Profile reviewed':RequestVisuals.action(h.action))}</dd></div><div><dt>Remark</dt><dd>${esc([h.targetName?'To '+h.targetName:'',h.note].filter(Boolean).join(' · ')||'—')}</dd></div></dl>`:'';
  const node=(index,title,name,state,badge,event,controls='')=>`<li class="oa-${state}" data-access-node="${index}" ${index===2&&r?.canRecall?'data-can-recall="true"':''} ${state==='current'?'aria-current="step"':''}>${RequestVisuals.icon(state,index===1?'submit':index===3?'complete':'review')}<span class="oa-badge">${esc(badge)}</span><strong>${esc(title)}</strong><small>${RequestVisuals.person(event||((index===1||index===3)?r?.employee||e:index===2?r?.reviewer||(r?.canReview?e:{name}):{name}),name)}</small>${audit(event)}${controls}</li>`;
  const profileControls=r?.canReview&&profilePending
   ?r.fields?.eid
    ?'<div class="request-review-controls"><p class="info-note">Check the employee name and EID against employee records, then review the requested sign-in ID.</p></div>'
    :'<p class="info-note">Return for revision to request the employee EID.</p>'
   :'';
  const reviewControls=r?.canReview?'<div class="request-review-controls"><label>Review remarks<textarea data-access-note maxlength="2000">'+esc(r.reviewDraft?.note||'')+'</textarea></label><div class="request-review-buttons">'+(profilePending?(r.fields?.eid?'<button type="button" data-access-profile-review class="profile-primary">Confirm profile reviewed</button>':''):'<button type="button" data-access-action="approve">Approve</button>')+'<button type="button" data-access-action="reject">Reject</button><button type="button" data-access-action="return">Return for revision</button><button type="button" data-access-transfer>Transfer</button></div></div>':'';
  const completionControls='';
  const historicalNode=event=>`<li class="oa-${event.action==='reject'?'rejected':'complete'}" data-access-history="${esc(event.action)}">${RequestVisuals.icon(event.action==='reject'?'rejected':'complete')}<span class="oa-badge">${esc(event.action==='return'?'Returned for revision':event.action==='review-profile'?'Profile reviewed':RequestVisuals.action(event.action))}</span><strong>${esc(event.action==='review-profile'?'Employee profile review':event.position||(event.action==='submit'?'Employee':'Reviewer'))}</strong><small>${RequestVisuals.person(event)}</small>${audit(event)}</li>`;
  const submittedIndex=history.indexOf(submitted),reviewedIndex=reviewed?history.findLastIndex(event=>event.action===reviewed.action&&event.at===reviewed.at&&event.employeeId===reviewed.employeeId):-1;
  const changesBefore=history.filter((event,index)=>index<submittedIndex).map(historicalNode).join(''),changesAfter=history.filter((event,index)=>index>submittedIndex&&index!==reviewedIndex&&['approve','reject','return','transfer','recall'].includes(event.action)).map(historicalNode).join('');
  return `<section class="uniform-progress-panel new-access-progress" aria-label="Request progress"><div class="profile-panel-title"><h2>Request progress</h2>${r?'<button type="button" data-access-refresh class="profile-text-button">Refresh status</button>':''}</div><p class="oa-subtitle">Track the approval flow for this request</p><div class="request-workbench request-node-workbench uniform-progress"><ol class="oa-track">${changesBefore}${node(1,'Employee',r?.employee.name||e.name,r&&r.status!=='draft'?'complete':'current',r?.status==='draft'?'Revision required':r?'Submitted':'Not submitted',submitted)}${node(4,'Employee profile review','System Admin',profileReview?'complete':profilePending?'current':'upcoming',profileReview?'Reviewed':profilePending?'Pending review':r?.status==='draft'?'Awaiting revision':'Not recorded',profileReview,profileControls)}${changesAfter}${node(2,r?.reviewer?.position||'System Admin',reviewed?.name||r?.reviewer?.name||'System Admin',reviewed?r.status==='rejected'?'rejected':'complete':r&&!profilePending?'current':'upcoming',reviewed?reviewed.action==='return'?'Returned':r.status==='rejected'?'Rejected':'Approved':r?.status==='draft'?'Awaiting revision':profilePending?'Awaiting profile review':r?'Pending approval':'Awaiting submission',reviewed,reviewControls)}${node(3,'Automatic completion','System',completed?'complete':r?.status==='approved'?'current':'upcoming',completed?'Completed':r?.status==='rejected'?'Not required':r?.status==='approved'?'Awaiting completion':'Awaiting approval',completed,completionControls)}</ol></div></section>`;
 }
 function draw(){
  window.ExistingAccountAssignment?.clear(host);const r=selected,e=data?.employee,scope=r?.fields||e;if(!scope)return;const showProgress=Boolean(r&&host.closest('.request-manager'));
  const title=r?.title||scope.station+'/'+scope.account+' Request New Access';
  const field=(name,text,value,type='text',locked=false)=>`<label>${text}<input name="${name}" type="${type}" value="${esc(value||'')}" ${locked?'readonly':''} ${name==='eid'?'inputmode="numeric" pattern="[0-9]{1,12}" maxlength="12"':name==='email'?'maxlength="254"':'maxlength="100"'} required></label>`;
  host.innerHTML=`<div class="profile-panel-title"><h2>${esc(title)}</h2></div><p data-access-status role="status" aria-live="polite"></p>${r?`<p><strong>${esc(label(r))}</strong></p>${r.canDelete?'<button type="button" data-access-delete class="request-delete-button">Delete request</button>':''}`:'<p class="info-note">Submit to System Admin for approval. The request completes automatically after administrator approval.</p>'}<form data-access-form><div class="new-access-fields">${field('name','Employee name',r?.fields.name,'text',!!r&&!r.canEdit)}<label>Position<select name="position" required ${r&&!r.canEdit?'disabled':''}><option value="">Select a title</option>${requestedTitles.map(title=>`<option value="${esc(title)}" ${(r?.fields.position||'Agent')===title&&r?'selected':''}>${esc(title)}</option>`).join('')}</select></label>${field('eid','EID',r?.fields.eid,'text',!!r&&!r.canEdit)}${field('email','HALLMARK EMAIL or Email',r?.fields.email,'text',!!r&&!r.canEdit)}${field('station','Station',scope.station,'text',!!r&&!r.canEdit)}${field('account','Main account',scope.account,'text',!!r&&!r.canEdit)}<label class="new-access-remark"><span>RMK <small>(Optional)</small></span><textarea name="rmk" maxlength="2000" ${r&&!r.canEdit?'readonly':''}>${esc(r?.fields.rmk||'')}</textarea></label></div>${(!r&&data.canCreate)||r?.canEdit?'<button type="submit" class="profile-primary">'+(r?'Resubmit request':'Submit request')+'</button>':''}</form>${showProgress?progress(r,e):''}`;
  async function perform(work){if(busy)return;const run=selectionRun;busy=true;const buttons=[...host.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{const result=await work();if(run!==selectionRun){window.dispatchEvent(new Event('request-changed'));return;}if(result.deleted){selected=null;requestId=crypto.randomUUID();host.innerHTML='<p role="status">Request deleted.</p>';}else{selected=result;draw();}window.dispatchEvent(new Event('request-changed'));}catch(error){host.querySelector('[data-access-status]').textContent=error.message;}finally{busy=false;buttons.forEach(b=>{if(b.isConnected)b.disabled=false;});}}
  host.refreshAccountCheck=null;
  const loginField=host.querySelector('[name="email"]');
  if(loginField&&(!r||r.canEdit||data.canCreate||data.canManageRequests)){
   const hint=document.createElement('small');hint.className='info-note';hint.setAttribute('data-access-account-check','');hint.setAttribute('role','status');hint.setAttribute('aria-live','polite');hint.id='new-access-account-check';loginField.setAttribute('aria-describedby',hint.id);loginField.after(hint);
   let checkRun=0,timer,checkedIdentifier='';
   async function checkAccount(){const identifier=loginField.value.trim();if(identifier===checkedIdentifier)return;const current=++checkRun;if(!identifier){hint.textContent='';return;}hint.textContent='Checking sign-in account…';try{const result=await api('/check-account',{identifier});if(current!==checkRun||!loginField.isConnected||loginField.value.trim()!==identifier)return;hint.textContent=result.exists?(result.disabled?'This sign-in account already exists and is disabled. Contact an administrator.':'This sign-in account already exists. Review the existing account before requesting new access.'):'No existing sign-in account found.';checkedIdentifier=identifier;hint.dataset.exists=String(result.exists);if(!r)window.ExistingAccountAssignment?.show(host,result,{identifier,save:body=>api('/existing-accounts',body)});hint.style.color=result.exists?'#ad395b':'';}catch(error){if(current===checkRun&&loginField.isConnected)hint.textContent='Unable to check this account. '+error.message;}}
   loginField.addEventListener('input',()=>{checkRun++;checkedIdentifier='';clearTimeout(timer);window.ExistingAccountAssignment?.clear(host);hint.textContent='';hint.style.color='';delete hint.dataset.exists;if(loginField.value.trim().length>=3)timer=setTimeout(checkAccount,450);});
   loginField.addEventListener('blur',()=>{clearTimeout(timer);void checkAccount();});
   host.refreshAccountCheck=()=>{checkedIdentifier='';void checkAccount();};
   if(loginField.value.trim())void checkAccount();
  }
  host.querySelector('[data-access-form]').onsubmit=event=>{event.preventDefault();if(host.querySelector('[data-access-account-check]')?.dataset.exists==='true'){host.querySelector('[data-access-status]').textContent='This sign-in account already exists. Use the account panel to add accounts.';return;}if(selected&&!selected.canEdit||!data.canCreate)return;const fields=Object.fromEntries(new FormData(event.currentTarget));perform(()=>api('',{requestId:r?.id||requestId,revision:r?.revision,fields}));};
  if(showProgress)RequestVisuals.layout(host.querySelector('.new-access-progress'),{requester:r?.employee||e,role:'System Admin',status:!r?'Not submitted':({draft:'Revision required',pending:r.profileReview?'Pending approval':'Pending profile review',approved:'Approved',completed:'Completed',rejected:'Rejected'}[r.status]||r.status),submittedAt:r?.history?.find(event=>event.action==='submit')?.at,type:'Request New Access'});
  if(showProgress){const heading=host.querySelector('.current-approval-heading');if(heading){const pending=document.createElement('button');pending.type='button';pending.className='profile-primary review-pending-accounts';pending.dataset.reviewPendingAccounts='';pending.textContent='Processing';pending.requestFields={...r.fields};pending.requestId=r.id;pending.inlineReview=Boolean(r.canReview&&r.profileReview&&r.status==='pending');pending.getDefaultPassword=()=>initialPassword(r.id);pending.onAccountCreated=async()=>{let latest=await api('/'+r.id);if(latest.status!=='pending')return;if(!latest.profileReview)latest=await api('/'+r.id+'/decision',{revision:latest.revision,action:'review-profile'});const result=await api('/'+r.id+'/decision',{revision:latest.revision,action:'approve',note:host.querySelector('[data-access-note]')?.value.trim()||'Account created; approved automatically.'});if(selected?.id===r.id){selected=result;draw();}window.dispatchEvent(new Event('request-changed'));};pending.hidden=true;heading.append(pending);window.dispatchEvent(new CustomEvent('pending-accounts-mount',{detail:pending}));}}
  host.querySelectorAll('[data-access-action]').forEach(b=>b.onclick=()=>{const field=host.querySelector('[data-access-note]');if(b.dataset.accessAction==='approve'&&!field.value.trim())field.value='Approve';const note=field.value.trim();if(['reject','return'].includes(b.dataset.accessAction)&&!note){host.querySelector('[data-access-status]').textContent='Enter a reason for rejection or return.';return;}perform(async()=>{
   if(b.dataset.accessAction==='approve'){
    const account=await api('/check-account',{identifier:r.fields.email});
    if(account.disabled)throw Error('This sign-in account is disabled. Review it in Processing before approving.');
    if(!account.exists){if(!window.canProvisionReviewedAccess?.())throw Error('Account processing is not ready or you cannot create login accounts. Retry after Processing is available.');await window.provisionReviewedAccess({requestId:r.id,...r.fields,defaultPassword:initialPassword(r.id)});}
   }
   return api('/'+r.id+'/decision',{revision:r.revision,action:b.dataset.accessAction,note});
  });});
  const verifyProfile=host.querySelector('[data-access-profile-review]');
  if(verifyProfile)verifyProfile.onclick=()=>perform(()=>api('/'+r.id+'/decision',{revision:r.revision,action:'review-profile'}));
  const recall=host.querySelector('[data-access-recall]');if(recall)recall.onclick=()=>{if(confirm('Recall your review so you can edit and submit it again?'))perform(()=>api('/'+r.id+'/recall',{revision:r.revision}));};
  const transfer=host.querySelector('[data-access-transfer]');if(transfer)transfer.onclick=async()=>{
   transfer.disabled=true;
   try{const options=await api('/'+r.id+'/transfer-options');if(options.revision!==r.revision)throw Error('Request changed. Refresh before transferring.');const employeeId=await RequestVisuals.pickEmployee({people:options.people});if(employeeId)await perform(()=>api('/'+r.id+'/decision',{revision:r.revision,action:'transfer',employeeId,note:host.querySelector('[data-access-note]').value.trim()}));}
   catch(error){host.querySelector('[data-access-status]').textContent=error.message;}
   finally{transfer.disabled=false;}
  };
  const remove=host.querySelector('[data-access-delete]');if(remove)remove.onclick=()=>{if(confirm('Delete this request? It will be removed from requests and approvals.'))perform(()=>api('/'+r.id+'/lifecycle',{revision:r.revision,action:'delete'}));};
  const refresh=host.querySelector('[data-access-refresh]');if(refresh)refresh.onclick=()=>perform(()=>api('/'+r.id));
 }
 window.addEventListener('focus',()=>{if(!host.hidden)host.refreshAccountCheck?.();});
 picker.addEventListener('change',()=>{host.hidden=picker.value!=='new-access';if(!host.hidden&&data?.canCreate){selected=null;requestId=crypto.randomUUID();draw();}});
 window.addEventListener('start-new-request',()=>{selectionRun++;selected=null;requestId=crypto.randomUUID();host.hidden=!accessOnly;if(accessOnly&&data?.canCreate){picker.value='new-access';draw();}});
 window.addEventListener('open-report-request',async event=>{
  if(event.detail.kind!=='new-access')return;host.hidden=false;
  const run=++selectionRun;try{const record=await api('/'+event.detail.id);if(run!==selectionRun)return;selected=record;draw();host.scrollIntoView({block:'start'});}catch(error){host.textContent=error.message;}
 });
 if(accessOnly){host.hidden=false;host.innerHTML='<p class="info-note">Sign in to request new access.</p>';new MutationObserver(()=>{const other=[...picker.options].filter(option=>option.value!=='new-access');if(other.length)other.forEach(option=>option.remove());}).observe(picker,{childList:true});}
 firebase.auth().onAuthStateChanged(async user=>{
  const version=++generation;reviewPasswords.clear();selected=null;data=null;host.hidden=true;host.replaceChildren();updateType();if(!user)return;
  try{const loaded=await api();if(version!==generation)return;data=loaded;updateType();}catch(error){if(version===generation){host.hidden=false;host.textContent=error.message;}}
 });
})();
