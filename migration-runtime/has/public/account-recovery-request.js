(() => {
  const content = document.getElementById('uniform-content'); if (!content) return;
  const host = document.createElement('section'); host.className = 'profile-panel personal-panel account-recovery-report'; host.hidden = true; content.append(host);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13v-2a8 8 0 0 1 16 0v2M4 12H2v7h4v-7Zm16 0h2v7h-4v-7Zm0 7c0 3-3 3-6 3"/></svg>';
  let current, run = 0, busy = false;
  async function api(path, body) {
    const user = firebase.auth().currentUser; if (!user) throw Error('Please sign in again.');
    const response = await fetch((window.MU_API_BASE || location.origin).replace(/\/$/,'') + '/account-recovery-api' + path, { method:body === undefined?'GET':'POST',cache:'no-store',signal:AbortSignal.timeout(40000),headers:{...(window.workspaceHeaders?.()||{}),Authorization:'Bearer '+await user.getIdToken(),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}) });
    const data = await response.json(); if (!response.ok) throw Object.assign(Error(data.error || 'Unable to load account recovery.'), {code:data.code}); return data;
  }
  function draw(record, choices = []) {
    current = record; const f = record.fields, change = record.emailChange;
    const state = record.passkeyReset?.state==='awaiting-confirmation'?'Awaiting registered email confirmation':record.fields.issueKey==='lost-passkey'&&record.automation?.status==='manual'?'Administrator assistance required':change?.sync?.status==='failed' ? 'Email recovery needs attention' : change?.verificationConfirmedAt && change.state==='awaiting-verification' ? 'Email verified · synchronizing account' : record.rebuild?.state==='failed' ? 'Recreation needs attention' : record.rebuild&&record.status==='approved' ? 'Recreating login account' : change?.state === 'awaiting-verification' ? 'Awaiting new email verification' : {pending:'Pending',approved:'Approved',completed:'Completed',rejected:'Rejected'}[record.status] || record.status;
    const values = [['Full name (reference only)',f.name],['Employee ID',f.eid],['Station',f.station],['Account',f.account],['Request type',f.issue],['Contact email',f.email],['Registered email',f.registeredEmail || 'Not provided'],['Identity verification',record.identityVerification === 'system-verified'?'Verified automatically':record.identityVerification === 'verified'?'Verified by administrator':'Required']];
    if(record.fields.issueKey==='lost-passkey')values.push(['Recovery operation','Registered email confirmation → reset old passkeys → bind a new passkey']);
    if (record.rebuild) values.push(['Recovery operation','Recreate unverified login & send Welcome Email']);
    if (change) values.push(['Previous login email',change.oldEmail],['New login email',change.newEmail]);
    host.innerHTML = `<header class="recovery-review-heading"><span class="recovery-review-icon">${icon}</span><div><h2>Account Recovery Request</h2><p>${esc(record.reference)}</p></div><span class="recovery-review-status" data-state="${esc(record.status)}">${esc(state)}</span></header><dl class="recovery-review-details">${values.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl><section class="recovery-reason"><h3>Reason</h3><p>${esc(f.reason)}</p></section>${change?.state==='awaiting-verification'&&!change.verificationConfirmedAt?'<p class="info-note">A verification link is being sent to the new email address. The previous login email is replaced only after the employee verifies the new address.</p>':''}
      ${record.fields.issueKey==='lost-passkey'&&record.automation?.status==='manual'?`<p class="info-note">${esc(record.automation.reason)} Verify identity and use the employee security settings to reset passkeys. Name is for reference only.</p>`:''}${record.canReview&&record.status==='pending'&&!record.rebuild?.oldDeleted?`<form class="recovery-review-form"><h3>Review request</h3>${['email-access','verification-expired','passkey-rebuild'].includes(f.issueKey)?`<label>Employee account<select name="employeeId" required><option value="">Select the employee after verifying their identity</option>${choices.map(person=>`<option value="${esc(person.id)}">${esc([person.name,person.eid,person.station,person.account,person.email].filter(Boolean).join(' · '))}</option>`).join('')}</select></label>${f.issueKey==='email-access'?`<label>New login email<input type="email" name="newEmail" maxlength="254" value="${esc(f.email)}" required></label><p class="info-note">Approve to send verification to this new address. The existing account is retained.</p>`:`<p class="info-note">${f.issueKey==='passkey-rebuild'?'Passkey recovery failed. Approving will delete the existing login and its passkeys, retain the employee profile, recreate the login, and send a new Welcome Email. Independently verify identity before proceeding.':'Only an unverified login with no completed security setup can be recreated. Employee details are retained and a new Welcome Email will be sent.'}</p><label class="recovery-identity-check"><input name="recreateConfirmed" type="checkbox">Delete the old unverified login account, recreate it, and send a new Welcome Email.</label>`}`:''}<label>Identity verification method / reference<input name="identityNote" minlength="10" maxlength="500" placeholder="How did you verify the employee's identity?"></label><label class="recovery-identity-check"><input name="identityVerified" type="checkbox">I have independently verified this employee's identity.</label><label>Response / resolution<textarea name="note" minlength="10" maxlength="2000" rows="4" placeholder="Explain your decision or the assistance provided. This response will be included in the email."></textarea></label><div class="recovery-review-actions"><button type="button" data-reject>Reject</button>${f.issueKey!=='lost-passkey'?`<button type="button" class="profile-primary" data-approve>${['verification-expired','passkey-rebuild'].includes(f.issueKey)?'Verify &amp; Recreate Account':'Verify &amp; Approve'}</button>`:''}</div></form>`:''}
      ${change?.sync?.status==='failed'?`<p class="info-note">${esc(change.sync.error)} Automatic retry: ${esc(new Date(change.sync.nextAttempt).toLocaleString())}</p><button type="button" data-retry-email-sync>Retry email synchronization</button>`:''}${record.rebuild?.state==='failed'?`<p class="recovery-review-feedback">${esc(record.rebuild.error)}</p>${record.canRetryRebuild?'<button type="button" data-retry-rebuild>Retry recreation</button>':''}`:''}<p class="recovery-review-feedback" role="status" aria-live="polite"></p><a class="recovery-reauth" hidden>Verify your passkey again</a>${record.canResendVerification?'<button type="button" class="profile-text-button" data-resend>Resend verification email</button>':''}<button type="button" class="profile-text-button" data-refresh>Refresh status</button><section class="recovery-history"><h3>Request history</h3>${record.history.map(event=>`<article><strong>${esc(event.label || event.action)}</strong><small>${esc(event.name || '')} · ${esc(new Date(event.at).toLocaleString('en-US',{timeZone:'America/Los_Angeles',dateStyle:'medium',timeStyle:'short'}))} PT</small>${event.note?`<p>${esc(event.note)}</p>`:''}</article>`).join('')}</section>`;
    async function perform(action) {
      if (busy) return; const status = host.querySelector('.recovery-review-feedback'); status.textContent = ''; busy = true;
      const buttons = [...host.querySelectorAll('button')]; buttons.forEach(button=>button.disabled=true);
      try { await action(); await load(record.id); window.dispatchEvent(new Event('request-changed')); }
      catch(error) { status.textContent=error.message; if(['PASSKEY_REAUTH_REQUIRED','REAUTH_REQUIRED','PASSKEY_REQUIRED'].includes(error.code)){const link=host.querySelector('.recovery-reauth');link.href='/has-login.html?reauth=1&next='+encodeURIComponent('/has-form?request='+record.id);link.hidden=false;} }
      finally { busy = false; buttons.forEach(button=>button.disabled=false); }
    }
    const review = host.querySelector('form');
    const employeeSelect = review?.querySelector('select[name="employeeId"]');
    if (employeeSelect) window.createSearchableSelect(employeeSelect, {
      placeholder: 'Search name, employee ID, email, station or account',
      noMatches: 'No matching employee accounts', emptyPlaceholder: true, matchTokens: true
    });
    function decide(action) {
      const data=Object.fromEntries(new FormData(review));data.identityVerified=review.elements.identityVerified.checked;data.recreateConfirmed=review.elements.recreateConfirmed?.checked===true;
      if (String(data.note||'').trim().length < 10) { host.querySelector('.recovery-review-feedback').textContent='Enter a response or resolution note (at least 10 characters).'; return; }
      if (action==='approve' && (!data.identityVerified || String(data.identityNote||'').trim().length<10)) { host.querySelector('.recovery-review-feedback').textContent='Verify the employee identity and record your verification method before approving.'; return; }
      if(action==='approve'&&['verification-expired','passkey-rebuild'].includes(f.issueKey)&&(!data.employeeId||!data.recreateConfirmed)){host.querySelector('.recovery-review-feedback').textContent='Select the employee and confirm login recreation.';return;}
      if (action==='approve' && f.issueKey==='email-access' && (!data.employeeId || !review.elements.newEmail.reportValidity())) return;
      perform(()=>api('/'+record.id+'/decision',{...data,action,revision:record.revision}));
    }
    host.querySelector('[data-approve]')?.addEventListener('click',()=>decide('approve'));
    host.querySelector('[data-reject]')?.addEventListener('click',()=>decide('reject'));
    review?.addEventListener('submit',event=>event.preventDefault());
    host.querySelector('[data-retry-email-sync]')?.addEventListener('click',()=>perform(()=>api('/'+record.id+'/retry-email-sync',{revision:record.revision})));
    host.querySelector('[data-retry-rebuild]')?.addEventListener('click',()=>perform(()=>api('/'+record.id+'/retry-rebuild',{revision:record.revision})));
    host.querySelector('[data-refresh]').onclick=()=>perform(()=>Promise.resolve());
    host.querySelector('[data-resend]')?.addEventListener('click',()=>perform(()=>api('/'+record.id+'/resend-verification',{revision:record.revision})));
  }
  async function load(id) {
    const version=++run; const record=await api('/'+encodeURIComponent(id));
    const choices=record.canReview&&['email-access','verification-expired','passkey-rebuild'].includes(record.fields.issueKey)?(await api('/'+encodeURIComponent(id)+'/targets')).employees:[];
    if(version!==run)return;host.hidden=false;draw(record,choices);
  }
  window.addEventListener('open-report-request',event=>{
    if(event.detail.kind!=='account-recovery')return;
    host.hidden=false;host.textContent='Loading account recovery request…';load(event.detail.id).catch(error=>{host.textContent=error.message;});
  });
  const picker=document.getElementById('request-type');
  picker?.addEventListener('change',()=>{
    run++;host.hidden=picker.value!=='account-recovery';
    if(!host.hidden)host.innerHTML=`<header class="recovery-review-heading"><span class="recovery-review-icon">${icon}</span><div><h2>Account Recovery Request</h2><p>Login assistance and email recovery</p></div></header><p class="info-note">Use Can't Login to request assistance. Your request will be sent to the administrator for identity verification and review.</p><a class="profile-primary recovery-submit-link" href="/cant-login?issue=other">Open recovery request</a>`;
  });
  window.addEventListener('start-new-request',()=>{run++;host.hidden=true;});
})();
