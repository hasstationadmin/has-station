(()=>{
 const $=id=>document.getElementById(id),form=$('setup-form'),input=form.elements.code;let busy=false;
 // Show the code as XXXX-XXXX while typing; letters only uppercase, look-alike characters ignored by the server.
 input.addEventListener('input',()=>{const raw=input.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);input.value=raw.length>4?raw.slice(0,4)+'-'+raw.slice(4):raw;});
 form.onsubmit=async event=>{
  event.preventDefault();if(busy)return;
  const code=input.value.trim();
  if(code.replace(/[^A-Za-z0-9]/g,'').length!==8){$('setup-status').textContent='Enter the 8-character setup code from your Welcome Email.';input.focus();return;}
  busy=true;$('setup-submit').disabled=true;$('setup-status').textContent='Checking your setup code…';
  try{
   const response=await fetch('/login-support-api/setup-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code}),signal:AbortSignal.timeout(40000)});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||'Unable to continue. Please retry.');
   if(data.signIn){$('setup-status').textContent='Your account is already set up. Opening sign-in…';location.replace('/has-login.html');return;}
   const url=new URL(data.passwordSetupUrl);
   if(url.origin!==location.origin||url.pathname!=='/reset-password.html')throw Error('Invalid password setup address. Please use Can’t Login?');
   $('setup-status').textContent='Email verified. Opening password setup…';location.replace(url.href);
  }catch(error){$('setup-status').textContent=error.message||'Unable to continue. Please retry.';busy=false;$('setup-submit').disabled=false;}
 };
})();
