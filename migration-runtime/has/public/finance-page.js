(() => {
 const root=document.querySelector('[data-finance-content]'),notice=document.getElementById('finance-access-notice');let run=0;
 window.financeRequest=async path=>{const user=window.firebase?.auth().currentUser;if(!user)throw Error('Please sign in to continue.');const response=await fetch('/finance-demo-api'+path,{cache:'no-store',headers:{Authorization:'Bearer '+await user.getIdToken()},signal:AbortSignal.timeout(20000)});const body=await response.json();if(!response.ok)throw Error(body.error||'Finance is unavailable.');return body;};
 async function check(user){const generation=++run;root.hidden=true;notice.hidden=false;notice.textContent=user?'Checking administrator access…':'Please sign in to continue.';if(!user){window.dispatchEvent(new CustomEvent('finance-access',{detail:{canAccess:false}}));return;}
  try{const access=await window.financeRequest('/access');if(generation!==run)return;if(!access.canAccess){notice.textContent='Finance is currently available only to the site administrator.';window.dispatchEvent(new CustomEvent('finance-access',{detail:access}));return;}
   const catalog=await window.financeRequest('/catalog');if(generation!==run)return;notice.hidden=true;root.hidden=false;window.financeCatalog=catalog;window.dispatchEvent(new CustomEvent('finance-access',{detail:{canAccess:true,catalog}}));
  }catch(error){if(generation===run)notice.textContent=error.message;}
 }
 document.querySelectorAll('[data-finance-self]').forEach(link=>{link.classList.add('is-current');link.setAttribute('aria-current','page');});
 if(window.firebase?.apps?.length)window.firebase.auth().onAuthStateChanged(check);else notice.textContent='Please sign in to open Finance.';
})();
