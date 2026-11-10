(() => {
 const auth=window.firebase?.apps?.length&&firebase.auth();
 if(!auth){location.replace('/has-login.html?next=%2Ffinance');return;}
 auth.onAuthStateChanged(async user=>{
  if(!user){location.replace('/has-login.html?next=%2Ffinance');return;}
  try{
   const response=await fetch('/finance-api/access',{cache:'no-store',headers:{Authorization:'Bearer '+await user.getIdToken()}});
   if(response.status===403){document.getElementById('finance-signin-status').textContent='Finance is currently available to the administrator only.';return;}
   if(!response.ok){location.replace('/has-login.html?next=%2Ffinance');return;}
   document.documentElement.removeAttribute('data-finance-signin');
  }catch{
   document.getElementById('finance-signin-status').textContent='Unable to verify sign-in. Please refresh to retry.';
  }
 });
})();
