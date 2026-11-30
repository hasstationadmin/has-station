(()=>{
 const $=id=>document.getElementById(id),params=new URLSearchParams(location.hash.slice(1));
 let passwordCode,verificationCode,busy=false;
 // An unusable link (expired, or usually already completed) goes straight to sign-in; Can’t Login? is offered there.
 const signIn=()=>{$('verification-status').textContent='Opening sign-in…';location.replace('/has-login.html');};
 try{const setup=new URL(params.get('setup'));passwordCode=setup.searchParams.get('oobCode')||new URLSearchParams(setup.hash.slice(1)).get('oobCode');verificationCode=new URL(params.get('verification')).searchParams.get('oobCode');if(!passwordCode||!verificationCode)throw Error();}
 catch{signIn();return;}
 async function check(complete=false){
  if(busy)return;busy=true;$('complete-verification').disabled=true;$('retry-verification').hidden=true;
  $('verification-status').textContent=complete?'Completing verification…':'Checking your link…';
  try{
   const response=await fetch('/login-support-api/complete-verification',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({passwordCode,verificationCode,complete}),signal:AbortSignal.timeout(40000)});
   if(response.status===400){signIn();return;}
   const data=await response.json();if(!response.ok)throw Error(data.error||'Unable to complete verification. Please retry.');
   if(data.verified&&data.signIn){$('verification-status').textContent='Your email is verified. Opening sign-in…';location.replace('/has-login.html');return;}
   if(data.verified){const url=new URL(data.passwordSetupUrl);if(url.protocol!=='https:'||!(url.origin===location.origin&&url.pathname==='/reset-password.html'||url.hostname==='has-station.firebaseapp.com'&&url.pathname==='/__/auth/action'&&url.searchParams.get('mode')==='resetPassword'))throw Error('Invalid password setup address. Please use Can’t Login?');location.replace(url.href);return;}
   $('verification-status').textContent='Your email is ready to verify. Continue to set your password.';$('complete-verification').hidden=false;
  }catch(error){$('verification-status').textContent=error.message||'Unable to check your link. Please retry.';$('retry-verification').hidden=false;}
  finally{busy=false;$('complete-verification').disabled=false;}
 }
 $('complete-verification').onclick=()=>check(true);$('retry-verification').onclick=()=>check(false);void check(false);
})();
