(() => {
 const auth=window.firebase?.apps?.length ? firebase.auth() : null;let generation=0;
 // Split accounts (LHG → LH, LX): DA requests carry the selected airline.
 const withPart=path=>window.hasDaPart&&/^\/da\//.test(path)?path+(path.includes('?')?'&':'?')+'part='+encodeURIComponent(window.hasDaPart):path;
 window.hasReportRequest=async(path='',body)=>{
 path=withPart(path);
  const user=auth?.currentUser;if(!user)throw Error('Please sign in first.');
  const response=await fetch((window.MU_API_BASE||'https://has-station.com').replace(/\/$/,'')+'/has-report-api'+path,{method:body?'POST':'GET',cache:'no-store',signal:AbortSignal.timeout(30000),headers:{...(window.workspaceHeaders?.()||{}),Authorization:'Bearer '+await user.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(auth.currentUser!==user)throw Error('Your sign-in changed. Reload the report.');if(!response.ok){const data=await response.json();throw Object.assign(Error(data.error||'Unable to load report.'),{status:response.status});}return /\/(export|preview)$/.test(path.split('?')[0])?response.blob():response.json();
 };
 window.hasReportStream=async(path,signal)=>{
 path=withPart(path);
  const user=auth?.currentUser;if(!user)throw Object.assign(Error('Please sign in first.'),{status:401});
  const response=await fetch((window.MU_API_BASE||'https://has-station.com').replace(/\/$/,'')+'/has-report-api'+path,{cache:'no-store',signal,headers:{...(window.workspaceHeaders?.()||{}),Authorization:'Bearer '+await user.getIdToken(),Accept:'text/event-stream'}});
  if(auth.currentUser!==user)throw Object.assign(Error('Your sign-in changed.'),{status:401});
  if(!response.ok){const data=await response.json().catch(()=>({}));throw Object.assign(Error(data.error||'Live updates are unavailable.'),{status:response.status});}return response;
 };
 const publish=detail=>{window.hasReportContext=detail;const admin=document.getElementById('profile-admin-nav');if(admin&&typeof detail.canAdmin==='boolean')admin.hidden=!detail.canAdmin;document.querySelectorAll('[data-checklist-access]').forEach(link=>{link.hidden=!detail.canChecklist&&!detail.canEpn;if(['/has-checklist','/has-checklist.html'].includes(location.pathname)){link.classList.add('is-active');link.setAttribute('aria-current','page');}});window.dispatchEvent(new CustomEvent('has-report-context',{detail}));};
 const accountHeader=()=>window.workspaceHeaders?.()['X-Workspace-Account']||'';
 function accountReady(){
  if(window.workspaceAccountReady)return Promise.resolve();
  return new Promise(resolve=>{const finish=()=>{clearTimeout(timer);window.removeEventListener('workspace-account-ready',finish);resolve();};const timer=setTimeout(finish,2000);window.addEventListener('workspace-account-ready',finish);});
 }
 async function load(user,attempt=0){
  const current=++generation;
  document.querySelectorAll('[data-report-access]').forEach(a=>a.hidden=true);
  publish({error:user?'Checking report access…':'Please sign in first.'});
  if(!user){
   if(/^\/has-report(?:-dashboard)?(?:\.html)?\/?$/.test(location.pathname)){
    location.replace('/has-login.html?next='+encodeURIComponent(location.pathname+location.search));
   }
   return;
  }
  await accountReady();
  if(current!==generation||auth.currentUser!==user)return;
  const scope=accountHeader();
  try{
   const context=await window.hasReportRequest('/context');
   if(current!==generation||auth.currentUser!==user)return;
   if(accountHeader()!==scope&&attempt<2)return load(user,attempt+1);
   document.querySelectorAll('[data-report-access]').forEach(a=>a.hidden=new URL(a.href,location.href).searchParams.has('kind')?!context.permissions[new URL(a.href,location.href).searchParams.get('kind')]:!Object.values(context.permissions).some(Boolean));
   publish(context);
  }catch(error){if(current===generation)publish({error:error.message});}
 }
 auth?.onAuthStateChanged(user=>{void load(user);});
 window.addEventListener('workspace-account-ready',()=>{const user=auth?.currentUser;if(user)void load(user);});
})();
