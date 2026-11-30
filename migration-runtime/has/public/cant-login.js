(() => {
  const $ = id => document.getElementById(id);
  const form = $('login-help-form'), resetForm = $('password-reset-form');
  const button = $('send-request'), status = $('form-status'), picker = $('issue-picker');
  let requestId = crypto.randomUUID(), submittedPayload = null, sending = false, issue = 'password';
  picker.addEventListener('change', event => {
    if (event.target.name !== 'issue') return;
    issue = event.target.value;
    const selfService = ['password','change-password','welcome','verification-expired'].includes(issue);
    resetForm.hidden = !selfService; form.hidden = selfService;
    $('email-action-title').textContent = issue==='verification-expired'?'Resend verification email':issue==='change-password'?'Set or change your password':issue==='welcome'?'Resend your Welcome Email':'Reset your password';
    $('request-manual-help').textContent = $('success-manual-help').textContent = issue==='verification-expired'?'Still cannot verify? Request account recreation':'Still need help? Request administrator assistance';
    $('email-action-description').textContent = issue==='verification-expired'?'Enter your registered email. We will send a fresh verification link first. Account recreation is only a fallback.':issue==='change-password'?'Enter your login email to create a password if you have not set one yet, or change your current password.':issue==='welcome'?'Enter your registered email. We can resend the Welcome Email if the account is active and has not completed security setup.':'Enter your registered email address to request a password reset link.';
    $('send-reset').textContent = issue==='verification-expired'?'Resend verification email →':issue==='change-password'?'Send password change link →':issue==='welcome'?'Check account & resend →':'Send reset link →';
    $('use-forgot-password').hidden=true;
    $('reason-field').hidden=['lost-passkey','passkey-rebuild'].includes(issue);form.elements.reason.required=!['lost-passkey','passkey-rebuild'].includes(issue);
    $('registered-email-field').hidden = issue !== 'email-access';
    const emailHint=form.elements.email.closest('label').querySelector('span');emailHint.textContent=issue==='passkey-rebuild'?'Use your registered login email. An administrator will review this request.':issue==='lost-passkey'?'Use your registered login email. We will send a confirmation link.':'Use an email address you can check.';
    form.elements.registeredEmail.disabled = issue !== 'email-access';
    $('request-passkey-rebuild').hidden=issue!=='lost-passkey';
    $('request-description').textContent=issue==='passkey-rebuild'?'If resetting passkeys did not resolve your login problem, an administrator will verify your identity before deleting and recreating the login. Your employee profile is retained and a new Welcome Email will be sent. Name is for reference only.':['lost-passkey','passkey-rebuild'].includes(issue)?'We will match your email, station, account and EID, then send confirmation to your registered email. Confirm to reset old passkeys and set up a new one. Your name is for reference only.':issue==='verification-expired'?'We will check your details against your original account request. Eligible unverified accounts will be recreated automatically and receive a new Welcome Email. If the details cannot be verified, an administrator will review your request.':'Provide your details below. An administrator will verify your identity, review your request and follow up by email.';
    status.textContent = ''; $('reset-status').textContent = '';
  });
  form.elements.registeredEmail.disabled = true;
  function showSuccess(id) {
    form.hidden = resetForm.hidden = picker.hidden = $('issue-intro').hidden = true;
    const panel = $(id); panel.hidden = false; panel.focus();
  }
  function connectionError(error) {
    return ['TimeoutError','TypeError'].includes(error.name) ? 'The connection was interrupted. Your details are still here; please try again.' : error.message;
  }
  resetForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !resetForm.reportValidity()) return;
    sending = true; $('send-reset').disabled = true; $('send-reset').textContent = 'Sending…'; picker.disabled = true; $('reset-status').textContent = '';
    try {
      const response = await fetch(issue==='verification-expired'?'/login-support-api/verification':issue==='welcome'?'/login-support-api/welcome':'/auth-api/password-reset', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({email:$('reset-email').value.trim()}), signal: AbortSignal.timeout(40000) });
      if (!response.ok) { const result=await response.json().catch(()=>({}));$('use-forgot-password').hidden=result.code!=='ACCOUNT_ALREADY_USED';throw Error(result.error || (response.status === 429 ? 'Too many requests. Please wait 15 minutes before trying again.' : 'Unable to send the email. Please try again later.')); }
      $('email-success-message').textContent = issue==='verification-expired'?'If your account needs verification, a fresh link has been sent. If your email is already verified, return to sign in. Check your inbox and spam folder.':issue==='change-password'?'If this email address is registered, check your inbox and spam folder for a link to set or change your password.':issue==='welcome'?'Your Welcome Email has been sent. Check your inbox and spam folder, then follow the steps in the email.':'If this email address is registered, check your inbox and spam folder for a password reset link.';
      showSuccess('reset-success');
    } catch (error) { $('reset-status').textContent = connectionError(error); }
    finally { sending = false; picker.disabled = false; $('send-reset').disabled = false; $('send-reset').textContent = issue==='verification-expired'?'Resend verification email →':issue==='change-password'?'Send password change link →':issue==='welcome'?'Check account & resend →':'Send reset link →'; }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !form.reportValidity()) return;
    const fields = { ...Object.fromEntries(new FormData(form)), issue };
    const fingerprint = JSON.stringify(fields);
    if (submittedPayload !== null && submittedPayload !== fingerprint) requestId = crypto.randomUUID();
    submittedPayload = fingerprint;
    sending = true; picker.disabled = true; button.disabled = true; button.textContent = 'Sending…'; status.textContent = '';
    try {
      const response = await fetch('/login-support-api/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...fields, requestId }), signal: AbortSignal.timeout(40000) });
      const result = await response.json();
      if (!response.ok || !result.sent) throw Error(result.error || 'Your request could not be sent. Please try again.');
      $('request-success-message').textContent=issue==='passkey-rebuild'?'Your recreation request is saved. An administrator will verify your identity before deleting and recreating your login. Your employee profile will be retained.':issue==='lost-passkey'?'Your request is saved. If your registered details match, check your registered email for the confirmation link. Your passkeys are reset only after you confirm. Otherwise an administrator will assist.':'Your Account Recovery Request is saved. We will check your details and email you with the next steps.';
      document.getElementById('request-reference').textContent = 'Request reference: ' + result.reference;
      showSuccess('request-success');
    } catch (error) {
      status.textContent = connectionError(error);
    } finally {
      sending = false; picker.disabled = false; button.disabled = false; button.textContent = 'Submit request →';
    }
  });
  function manualHelp() {
    if (sending) return;
    $('reset-success').hidden = true; picker.hidden = $('issue-intro').hidden = false;
    const previousIssue=issue; const option = picker.querySelector(previousIssue==='verification-expired'?'[value="verification-expired"]':'[value="other"]'); option.checked = true;
    option.dispatchEvent(new Event('change', {bubbles:true}));
    resetForm.hidden = true; form.hidden = false;
    if ($('reset-email').value && !form.elements.email.value) form.elements.email.value = $('reset-email').value;
    form.elements.reason.value = form.elements.reason.value || (previousIssue === 'welcome' ? 'I have not received my Welcome Email.' : previousIssue === 'verification-expired' ? 'My email verification link has expired.' : 'I still need help signing in.');
    form.elements.email.focus();
  }
  $('request-manual-help').onclick = manualHelp;
  $('success-manual-help').onclick = manualHelp;
  $('use-forgot-password').onclick=()=>{const option=picker.querySelector('[value="password"]');option.checked=true;option.dispatchEvent(new Event('change',{bubbles:true}));$('reset-email').focus();};
  function requestRebuild(){
    if(sending)return;
    $('request-success').hidden=$('reset-success').hidden=$('passkey-confirmation').hidden=true;
    picker.hidden=$('issue-intro').hidden=false;$('passkey-rebuild-option').hidden=false;
    const option=picker.querySelector('[value="passkey-rebuild"]');option.checked=true;option.dispatchEvent(new Event('change',{bubbles:true}));form.elements.email.focus();
  }
  $('request-passkey-rebuild').onclick=$('confirm-passkey-rebuild').onclick=requestRebuild;
  const resetToken=new URLSearchParams((location.hash||'').slice(1)).get('passkey-reset');
  if(resetToken){
    history.replaceState(null,'',location.pathname+location.search);
    picker.hidden=form.hidden=resetForm.hidden=$('issue-intro').hidden=true;
    $('passkey-confirmation').hidden=false;
    $('confirm-passkey-reset').onclick=async()=>{
      const control=$('confirm-passkey-reset');if(control.disabled)return;control.disabled=true;$('passkey-confirm-status').textContent='Resetting passkeys…';
      try{
        const response=await fetch('/login-support-api/passkey-confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:resetToken}),signal:AbortSignal.timeout(40000)});
        const result=await response.json();if(!response.ok||!result.reset)throw Error(result.error||'Unable to reset passkeys. Please retry.');
        control.hidden=true;$('passkey-confirm-status').textContent='Passkeys reset. Sign in with your existing password and create a new passkey.';$('passkey-reset-signin').hidden=false;
      }catch(error){$('passkey-confirm-status').textContent=connectionError(error);}finally{control.disabled=false;}
    };
    return;
  }
  const initial = new URLSearchParams(location.search).get('issue');
  if (['other','email-access','verification-expired','welcome','change-password','lost-passkey','passkey-rebuild'].includes(initial)) { if(initial==='passkey-rebuild')$('passkey-rebuild-option').hidden=false;const option = picker.querySelector('[value="'+initial+'"]'); option.checked=true; option.dispatchEvent(new Event('change',{bubbles:true})); }
})();
