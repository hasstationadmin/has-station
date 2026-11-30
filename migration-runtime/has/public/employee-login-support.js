(()=>{
 const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};let generation=0;
 const time=value=>value?new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',dateStyle:'medium',timeStyle:'short'}).format(new Date(value))+' PT':'Not recorded';
 const labels={welcome_email_sent:'Welcome email sent',email_code_sent:'Sign-in code emailed',email_code_login:'Signed in with email code (backup)',verification_failed:'Security verification failed · method not recorded',passkey_login:'Signed in with passkey',passkey_verified:'Passkey verified',passkey_registered:'Passkey registered',passkey_removed:'Passkey removed',sessions_revoked:'Login sessions revoked',enrollment_authorized:'Passkey setup authorized',session_idle_expired:'Session expired after inactivity',recovery_code_used:'Recovery code used',recovery_completed:'Recovery completed',password_reset_email_sent:'Password reset email sent',password_reset_email_failed:'Password reset email failed',password_reset_email_sending:'Password reset email requested',employee_account_first_enrollment:'First passkey setup completed',password_device_enrollment:'Device passkey added after password sign-in',recovery_codes_rotated:'Recovery codes replaced'};
 window.addEventListener('employee-directory-ready',()=>{generation++;});
 window.addEventListener('employee-login-support-selected',async event=>{
  const run=++generation,{id,root,canStart}=event.detail,viewer=window.firebase?.auth().currentUser;if(!viewer)return;
  const active=()=>run===generation&&root.isConnected&&viewer===window.firebase?.auth().currentUser;
  async function api(path,body){const response=await fetch(path,{cache:'no-store',method:body?'POST':'GET',headers:{Authorization:'Bearer '+await viewer.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const value=await response.json();if(!response.ok)throw Object.assign(Error(value.error||'Login support is unavailable.'),{status:response.status,code:value.code});return value;}
  const endpoint='/employee-security-api/login-support/'+encodeURIComponent(id);let data;
  try{data=await api(endpoint);}catch(error){if(active()&&error.status!==403){const note=el('p','Login support could not be loaded. Refresh this employee to retry.');note.setAttribute('role','status');root.append(note);}return;}
  if(!active())return;
  const panel=el('section');panel.className='employee-login-support';panel.setAttribute('aria-label','Login support · Owner only');panel.append(el('h3','Login support'),el('p','Owner only · Account status, recorded issues and recovery actions'));root.append(panel);
  let working=false;
  const status=el('p');status.setAttribute('role','status');
  function guarded(){if(!canStart()){status.textContent='Save or discard employee changes before using login support actions.';return false;}return true;}
  function report(error){status.textContent=error.message;if(['PASSKEY_REAUTH_REQUIRED','PASSKEY_REQUIRED','REAUTH_REQUIRED'].includes(error.code)){const link=el('a','Verify your passkey, then reopen this employee');link.href='/has-login.html?reauth=1&next='+encodeURIComponent('/employee');status.append(document.createTextNode(' '),link);}}
  function draw(){
   panel.replaceChildren(el('h3','Login support'),el('p','Owner only · Times shown in Los Angeles time'));
   const facts=el('dl');for(const [label,value] of [['Login email',data.email||'Not linked'],['Email verification',data.emailVerified===null?'Unknown':data.emailVerified?'Verified':'Not verified'],['Last Firebase sign-in',time(data.lastSignInTime)],['Registered passkeys',String(data.credentialCount)],['Passkey setup authorization',data.enrollmentExpires?time(data.enrollmentExpires):'No active grant recorded']]){facts.append(el('dt',label),el('dd',value));}panel.append(facts);
   panel.append(el('h4','Issues and solutions'));
   if(!data.issues.length)panel.append(el('p','No account block was found in the available records. If the employee still cannot sign in, the cause needs confirmation.'));
   for(const issue of data.issues){const item=el('article');item.className='login-support-issue';item.append(el('strong',issue.problem),el('p',issue.solution));panel.append(item);}
   if(data.passkeys.length){const list=el('ul');for(const key of data.passkeys)list.append(el('li',(key.name||'Unnamed device')+' · Added '+time(key.created)+' · Last used '+time(key.last_used)));panel.append(el('h4','Passkey devices'),list);}
   const actions=el('div');actions.className='login-support-actions';const refresh=el('button','Refresh status');refresh.type='button';refresh.onclick=async()=>{if(working)return;refresh.disabled=true;try{const next=await api(endpoint);if(active()){data=next;draw();}}catch(error){if(active())report(error);}finally{refresh.disabled=false;}};actions.append(refresh);
   if(data.canResendWelcome&&data.emailVerified===false){const welcome=el('button','Resend welcome email');welcome.type='button';welcome.onclick=async()=>{if(working||!guarded())return;working=true;welcome.disabled=true;status.textContent='Sending welcome email…';try{const result=await api('/employee-security-api/welcome-resend/'+encodeURIComponent(id),{});if(active())status.textContent='Welcome email sent to '+result.email+'.';}catch(error){if(active())report(error);}finally{working=false;welcome.disabled=false;}};actions.append(welcome);}
   if(data.canResetPassword){const password=el('button','Send password reset email');password.type='button';password.onclick=async()=>{if(working||!guarded()||!confirm('Send a password reset email to '+data.email+'?'))return;working=true;password.disabled=true;try{const result=await api('/employee-security-api/password-reset/'+encodeURIComponent(id),{});if(active()){data=await api(endpoint);draw();status.textContent='Password reset email sent to '+result.email+'.';}}catch(error){if(active())report(error);}finally{working=false;password.disabled=false;}};actions.append(password);}
   if(data.canResetPasskey){const reset=el('button',data.credentialCount?'Reset passkey / authorize setup':'Authorize passkey setup');reset.type='button';reset.onclick=async()=>{if(working||!guarded())return;working=true;reset.disabled=true;try{const state=await api('/employee-admin-api/organization/passkey-authorization/'+encodeURIComponent(id));if(active())resetForm(state);}catch(error){if(active())report(error);}finally{working=false;reset.disabled=false;}};actions.append(reset);}
   if(data.canReCreate||data.recreation){
    const recreate=el('button',data.recreation?.state==='failed'?'Retry Re-Create':data.recreation?.state==='queued'?'Check Re-Create status':'Re-Create');recreate.type='button';
    recreate.onclick=async()=>{
     if(working||!guarded())return;working=true;recreate.disabled=true;
     try{
      const selected=await api('/employee-security-api/recreate/'+encodeURIComponent(id));
      const existing=selected.operation&&selected.operation.state!=='completed';
      if(!existing&&!confirm('Delete and re-create the login for '+selected.email+'? Old passkeys and sessions will be removed. The employee profile will be retained and a new Welcome Email will be sent.'))return;
      status.textContent='Re-creating login and sending Welcome Email…';
      let result=await api('/employee-security-api/recreate/'+encodeURIComponent(id),{requestId:existing?selected.operation.requestId:crypto.randomUUID(),version:selected.version,confirmation:selected.email});
      for(let attempt=0;active()&&result?.state==='queued'&&attempt<40;attempt++){
       await new Promise(resolve=>setTimeout(resolve,1500));if(!active())return;
       result=(await api('/employee-security-api/recreate/'+encodeURIComponent(id))).operation;
      }
      if(!active())return;
      data=await api(endpoint);draw();
      status.textContent=result?.state==='completed'?'Login re-created. Welcome Email sent to '+result.email+'.':result?.state==='failed'?(result.error||'Recreation needs attention. Retry to resume the same operation.'):'Recreation is still running. Refresh status to check progress.';
      window.dispatchEvent(new Event('request-changed'));
     }catch(error){if(active())report(error);}finally{working=false;recreate.disabled=false;}
    };actions.append(recreate);
   }
   panel.append(actions,status,el('h4','Login and operation history'));
   if(!data.history.length)panel.append(el('p','No recorded login or security operations for this employee.'));
   else{const wrap=el('div');wrap.className='login-support-history';const table=el('table'),head=el('tr');for(const name of ['Time (PT)','Event','Operator'])head.append(el('th',name));const thead=el('thead');thead.append(head);table.append(thead);const body=el('tbody');for(const item of data.history){const row=el('tr'),action=item.action==='setup_authorization_detail'?'Passkey setup authorized · '+item.reason+' · Expires '+time(item.expires)+(item.used_at?' · Used '+time(item.used_at):''):labels[item.action]||(item.action.startsWith('admin_reset:')?'Administrator reset · '+item.action.slice(12):item.action);row.append(el('td',time(item.at)),el('td',action),el('td',item.actor));body.append(row);}table.append(body);wrap.append(table);panel.append(wrap);}
   panel.append(el('p',data.coverage));
  }
  function resetForm(state){
   panel.querySelector('.login-support-reset')?.remove();const form=el('form');form.className='login-support-reset';form.append(el('h4','Verify identity before resetting'),el('p',state.credentialCount?'This revokes existing passkeys and sessions, and opens 7 days for replacement setup. The employee password stays the same.':'This opens 7 days for passkey setup. The employee must sign in with email and password.'));
   function input(label,type){const wrap=el('label',label),field=el('input');field.type=type;field.required=true;wrap.append(field);form.append(wrap);return field;}
   const identity=input('I independently verified this employee’s identity','checkbox'),email=input('Type the login email: '+state.email,'email'),reason=input('How was the employee identity verified? (10–300 characters)','text');reason.minLength=10;reason.maxLength=300;
   const revoke=state.credentialCount?input('Revoke existing passkeys and sessions','checkbox'):null;const save=el('button',state.credentialCount?'Reset and authorize 7 days':'Authorize 7 days');save.type='submit';const cancel=el('button','Cancel');cancel.type='button';cancel.onclick=()=>{if(!working)form.remove();};const notice=el('p');notice.setAttribute('role','status');form.append(save,cancel,notice);
   form.onsubmit=async event=>{event.preventDefault();if(working||!active()||!guarded())return;working=true;for(const field of form.querySelectorAll('input,button'))field.disabled=true;try{await api('/employee-admin-api/organization/passkey-authorization/'+encodeURIComponent(id),{version:state.version,identityVerified:identity.checked,revokeExisting:revoke?.checked||false,confirmation:email.value,reason:reason.value.trim()});if(active()){data=await api(endpoint);draw();status.textContent='Passkey setup authorized. Ask the employee to sign in with email and password and create a new passkey.';}}catch(error){if(active()){notice.textContent=error.message;report(error);}}finally{working=false;for(const field of form.querySelectorAll('input,button'))field.disabled=false;}};
   panel.querySelector('.login-support-actions').after(form);
  }
  draw();
 });
})();
