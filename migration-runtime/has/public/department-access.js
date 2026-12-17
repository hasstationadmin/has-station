// Pages built by workspace-shell.js load this file after the page is parsed, sometimes before
// Firebase is set up; wait for Firebase instead of giving up, or Employee/QA/FIN never appear.
function whenFirebase(start){
 const ready=()=>!!(window.firebase?.apps?.length&&typeof window.firebase.auth==='function');
 let done=false;const run=()=>{if(!done){done=true;start();}};
 const check=()=>{if(ready())run();};
 if(document.readyState!=='loading')check();
 if(done)return;
 document.addEventListener('DOMContentLoaded',check,{once:true});window.addEventListener('load',check,{once:true});
 const timer=setInterval(()=>{check();if(done)clearInterval(timer);},100);
 setTimeout(()=>{clearInterval(timer);run();},20000);
}
(() => {
 if(window.departmentAccessStarted)return;window.departmentAccessStarted=true;
 const menus=document.createElement('script');menus.src='/top-navigation.js?v=20261217-even-qa';document.head.append(menus);
 let auth=null,generation=0,employeeAccess=false,organizationAccess=false;
 function organizationLinks(){
  for(const link of document.querySelectorAll('.top-nav [data-organization-nav],.home-sidebar nav [data-organization-nav],.profile-sidebar nav [data-organization-nav]'))link.remove();
  for(const menu of document.querySelectorAll('.login-menu')){let link=menu.querySelector('[data-organization-nav]');if(!link){link=document.createElement('button');link.type='button';link.textContent='Organization';link.dataset.organizationNav='';link.onclick=()=>location.assign('/organization');menu.append(link);}link.hidden=!organizationAccess;}
 }
 function employeeLinks(){organizationLinks();for(const nav of document.querySelectorAll('.top-nav')){if(nav.querySelector('[data-employee-nav]'))continue;const link=document.createElement('a');link.href='/employee';link.textContent='Employee';link.dataset.employeeNav='';link.hidden=!employeeAccess;const admin=nav.querySelector('[data-top-admin]')||nav.querySelector('[data-department="hr"]');if(admin)admin.after(link);else nav.append(link);}}
 new MutationObserver(employeeLinks).observe(document.body,{childList:true,subtree:true});employeeLinks();
 const hr=()=>document.querySelectorAll('[data-department="hr"],#profile-admin-nav');
 const qa=()=>document.querySelectorAll('a[data-department="qa"]');
 function setAccess(canHr,canQa=false,canFinance=false,canEmployee=false,canOrganization=false,canQaFlight=canQa,canQaPbb=canQa){window.qaNavigationAccess={canViewFlightSchedule:canQaFlight,canView:canQaPbb};organizationAccess=canOrganization;employeeAccess=canEmployee;employeeLinks();for(const link of document.querySelectorAll('[data-employee-nav]')){link.hidden=!canEmployee;link.setAttribute('aria-disabled',String(!canEmployee));link.tabIndex=canEmployee?0:-1;}for(const link of hr()){link.hidden=!canHr;link.setAttribute('aria-disabled',String(!canHr));link.tabIndex=canHr?0:-1;if(canHr)link.setAttribute('href',link.dataset.departmentHref||'/admin');else link.removeAttribute('href');}for(const link of qa()){const allowed=link.closest('[data-top-qa]')?canQaPbb:canQa;link.hidden=!allowed;link.setAttribute('aria-disabled',String(!allowed));link.tabIndex=allowed?0:-1;if(allowed)link.href='/QA';else link.removeAttribute('href');}for(const link of document.querySelectorAll('[data-finance-nav]')){link.hidden=true;link.removeAttribute('href');link.setAttribute('aria-disabled','true');link.tabIndex=-1;}window.dispatchEvent(new CustomEvent('qa-navigation-access',{detail:window.qaNavigationAccess}));}
 document.addEventListener('click',event=>{if(event.target.closest('.top-nav [aria-disabled="true"]')){event.preventDefault();event.stopImmediatePropagation();}},true);
 let pending=null,lastLoaded=0,accessState={hr:false,qa:false,qaFlight:false,qaPbb:false,employee:false,organization:false},identityUid=null;
 const apply=()=>setAccess(accessState.hr,accessState.qa,false,accessState.employee,accessState.organization,accessState.qaFlight,accessState.qaPbb);
 async function refresh(force=false){
  const user=auth?.currentUser;if(!user){generation++;identityUid=null;lastLoaded=0;pending=null;accessState={hr:false,qa:false,qaFlight:false,qaPbb:false,employee:false,organization:false};apply();return;}
  if(identityUid!==user.uid){generation++;identityUid=user.uid;lastLoaded=0;pending=null;accessState={hr:false,qa:false,qaFlight:false,qaPbb:false,employee:false,organization:false};apply();}
  if(pending)return pending;if(!force&&Date.now()-lastLoaded<30000)return;
  const run=++generation;
  const task=(async()=>{try{const token=await user.getIdToken(),headers={...(window.workspaceHeaders?.()||{}),Authorization:'Bearer '+token};const base=(window.MU_API_BASE||'https://has-station.com').replace(/\/$/,''),withQa=!!document.querySelector('[data-department="qa"]');const use=(key,status,value)=>{if(run!==generation||auth.currentUser!==user)return;if(status<200||status>=300){if([401,403].includes(status)){accessState[key]=false;if(key==='qa'){accessState.qaFlight=false;accessState.qaPbb=false;}apply();}return;}if(!value)return;accessState[key]=key==='hr'?value.access?.canViewAccount===true:value.canAccess===true;if(key==='qa'){accessState.qaFlight=value.canViewFlightSchedule===true;accessState.qaPbb=value.canView===true;}apply();};const read=async(path,key)=>{try{const response=await fetch(base+path,{cache:'no-store',headers,signal:AbortSignal.timeout(15000)});use(key,response.status,response.ok?await response.json():null);}catch{}};let combined=null;try{const response=await fetch(base+'/navigation-api/access'+(withQa?'?qa=1':''),{cache:'no-store',headers,signal:AbortSignal.timeout(20000)});if(response.ok)combined=await response.json();}catch{}if(combined&&typeof combined==='object'){for(const key of ['hr','qa','employee','organization'])if(combined[key])use(key,combined[key].status,combined[key].body);}else await Promise.allSettled([read('/admin-accounts-api/access','hr'),withQa?read('/has-pbb-api/dashboard/qa-access','qa'):Promise.resolve(),read('/employee-api/access','employee'),read('/organization-api/access','organization')]);if(run===generation)lastLoaded=Date.now();}catch{}finally{if(run===generation)pending=null;}})();pending=task;return task;
 }
 function start(){setAccess(false,false);if(window.firebase?.apps?.length&&typeof firebase.auth==='function'){auth=firebase.auth();auth.onAuthStateChanged(()=>void refresh(true));}}
 window.addEventListener('focus',()=>{if(auth)refresh();});window.addEventListener('role-permissions-updated',()=>{lastLoaded=0;if(auth)void refresh(true);});
 window.addEventListener('workspace-profile',event=>{const detail=event.detail;if(auth?.currentUser===detail?.user&&(detail.profile?.navigationAdmin===true||detail.profile?.canOpenPersonnel===true&&String(detail.profile?.position||'').trim().toLowerCase()==='safety advocate')&&!sessionStorage.getItem('has-role-preview')&&!sessionStorage.getItem('has-employee-preview')){accessState.hr=true;accessState.employee=true;apply();}if(auth)void refresh(true);});
 whenFirebase(start);
 setInterval(()=>{if(auth?.currentUser)void refresh();},30000);
 setAccess(false,false);
})();

// A restricted QA account uses the shared Home schedule and QA navigation only.
(() => {
 let uid='',qaOnly=false;
 const style=document.createElement('style');
 style.textContent=`html[data-qa-only] .home-sidebar nav a:not([href="/home"]):not([href="/QA"]):not([href="/QA#flight-schedule"]),html[data-qa-only] .profile-sidebar nav a:not([href="/home"]):not([href="/QA"]):not([href="/QA#flight-schedule"]),html[data-qa-only] .top-nav>a:not([href="/home"]),html[data-qa-only] [data-top-admin],html[data-qa-only] [data-employee-nav],html[data-qa-only] [data-organization-nav],html[data-qa-only] .workspace-features,html[data-qa-only] [data-page-permissions],html[data-qa-only] #qa-account-settings,html[data-qa-only] .home-overview,html[data-qa-only] .home-hero,html[data-qa-only] .home-panels>:not(#qa-flight-view),html[data-qa-only] .login-menu>*:not([data-qa-signout]){display:none!important}`;
 document.head.append(style);
 function apply(value){
  qaOnly=value;document.documentElement.toggleAttribute('data-qa-only',value);
  if(!value)return;
  const path=location.pathname.replace(/^\/has\//,'/').replace(/\.html$/,'').toLowerCase();
  if(!['/home','/qa','/has-login','/login','/cant-login'].includes(path)){location.replace('/home');return;}
  for(const menu of document.querySelectorAll('.login-menu'))for(const node of menu.children)if(/sign out|log out/i.test(node.textContent))node.setAttribute('data-qa-signout','');
  for(const link of document.querySelectorAll('.home-brand'))link.setAttribute('href','/home');
 }
 new MutationObserver(()=>{if(qaOnly)apply(true);}).observe(document.body,{childList:true,subtree:true});
 window.addEventListener('workspace-profile',event=>{if(event.detail?.user?.uid===firebase.auth().currentUser?.uid)apply(event.detail.profile?.qaOnly===true);});
 async function start(){if(!window.firebase?.apps?.length)return;firebase.auth().onAuthStateChanged(async user=>{uid=user?.uid||'';apply(false);if(!user)return;try{const response=await fetch('/account-mode-api',{headers:{Authorization:'Bearer '+await user.getIdToken()},cache:'no-store'});if(response.ok&&uid===user.uid)apply((await response.json()).qaOnly===true);}catch{}});}
 whenFirebase(start);
})();

// FIN (right of QA) is shown only to the server owner; /has-report-api/fin-access decides.
(() => {
 let allowed=false,uid='';
 function place(){
  for(const nav of document.querySelectorAll('.top-nav')){
   let link=nav.querySelector('[data-fin-nav]');
   if(!allowed){link?.remove();continue;}
   if(!link){link=document.createElement('a');link.href='/fin';link.textContent='FIN';link.dataset.finNav='';if(/^\/fin(?:\.html)?\/?$/i.test(location.pathname))link.setAttribute('aria-current','page');}
   const qa=[...nav.children].filter(node=>node.matches('[data-top-qa],[data-department="qa"]')).at(-1);
   if(qa){if(qa.nextElementSibling!==link)qa.after(link);}else if(link.parentElement!==nav)nav.append(link);
  }
 }
 new MutationObserver(()=>{if(allowed)place();}).observe(document.documentElement,{childList:true,subtree:true});
 async function check(user){
  uid=user?.uid||'';allowed=false;place();if(!user)return;
  try{const response=await fetch((window.MU_API_BASE||'https://has-station.com').replace(/\/$/,'')+'/has-report-api/fin-access',{cache:'no-store',headers:{...(window.workspaceHeaders?.()||{}),Authorization:'Bearer '+await user.getIdToken()},signal:AbortSignal.timeout(15000)});if(response.ok&&uid===user.uid){allowed=(await response.json()).canAccess===true;place();}}catch{}
 }
 function start(){if(window.firebase?.apps?.length&&typeof firebase.auth==='function')firebase.auth().onAuthStateChanged(user=>void check(user));}
 whenFirebase(start);
})();
