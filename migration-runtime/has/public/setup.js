(()=>{
 const $=id=>document.getElementById(id),form=$('setup-form');let busy=false;
 form.onsubmit=async event=>{
  event.preventDefault();if(busy)return;
  const email=form.elements.email.value.trim(),code=form.elements.code.value.trim();
  if(!email||!code){$('setup-status').textContent='Enter your login email and setup code.';return;}
  busy=true;$('setup-submit').disabled=true;$('setup-status').textContent='Checking your setup code…';
  try{
   const response=await fetch('/login-support-api/setup-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,code}),signal:AbortSignal.timeout(40000)});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||'Unable to continue. Please retry.');
   if(data.signIn){$('setup-status').textContent='Your account is already set up. Opening sign-in…';location.replace('/has-login.html');return;}
   const url=new URL(data.passwordSetupUrl);
   if(url.origin!==location.origin||url.pathname!=='/reset-password.html')throw Error('Invalid password setup address. Please use Can’t Login?');
   $('setup-status').textContent='Email verified. Opening password setup…';location.replace(url.href);
  }catch(error){$('setup-status').textContent=error.message||'Unable to continue. Please retry.';busy=false;$('setup-submit').disabled=false;}
 };
})();
