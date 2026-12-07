(() => {
window.MU_API_BASE=location.origin;
const scrollbarStyle=document.createElement('link');scrollbarStyle.rel='stylesheet';scrollbarStyle.href='/ui-scrollbars.css?v=20261110-hidden-tracks-v1';document.head.append(scrollbarStyle);
const initialFetch=window.fetch.bind(window);
window.fetch=(input,options={})=>{const id=sessionStorage.getItem('has-employee-preview');try{const url=new URL(typeof input==='string'?input:input.url,location.href);if(id&&url.origin===location.origin&&/\/[a-z-]+-api(?:\/|$)/.test(url.pathname)&&!/^\/(?:auth-api|employee-preview-api|role-permissions-api|has-page-api)(?:\/|$)/.test(url.pathname)){const headers=new Headers(input instanceof Request?input.headers:undefined);new Headers(options.headers||{}).forEach((value,key)=>headers.set(key,value));if(!headers.has('X-HAS-Employee-Preview'))headers.set('X-HAS-Employee-Preview',id);return initialFetch(input,{...options,headers})}}catch{}return initialFetch(input,options)};
const baseFetch=window.fetch.bind(window);let redirecting=false;
window.fetch=async(input,options={})=>{
 let response=await baseFetch(input,options);
 try{
  const url=new URL(typeof input==='string'?input:input.url,location.href);
  const localApi=url.origin===location.origin&&/\/[a-z-]+-api(?:\/|$)/.test(url.pathname);
  let error;
  if(localApi&&response.status===403)error=await response.clone().json().catch(()=>null);
  const method=String(options.method||(input instanceof Request?input.method:'GET')).toUpperCase();
  if(error?.error==='Employee preview is available only to the server owner.'&&['GET','HEAD'].includes(method)){
   for(const key of ['has-employee-preview','has-employee-preview-workspace','has-role-preview','has-role-preview-account'])sessionStorage.removeItem(key);
   window.dispatchEvent(new Event('has-preview-reset'));
   const headers=new Headers(input instanceof Request?input.headers:undefined);
   new Headers(options.headers||{}).forEach((value,key)=>headers.set(key,value));
   headers.set('X-HAS-Employee-Preview','');
   response=await baseFetch(input,{...options,headers});
   error=response.status===403?await response.clone().json().catch(()=>null):null;
  }
  if(localApi&&!url.pathname.startsWith('/auth-api')&&!redirecting&&(response.status===401||error?.code==='EMAIL_VERIFICATION_REQUIRED')){
   redirecting=true;location.replace('/has-login.html?reauth=1&next='+encodeURIComponent(location.pathname+location.search));
  }
 }catch{}
 return response;
};
function clean(){document.querySelectorAll('a[href]').forEach(a=>{if(a.matches('header a.home-brand,header a.profile-brand,header a.has-brand,header a.flight-brand,header a.brand')){a.setAttribute('href','/home');a.hidden=false;return;}if(/^\/(?:has\/)?(?:briefing|schedule|read-sign|flights|attendance(?:-request)?|finance(?:-report-center)?)(?:[.\/?#]|$)/i.test(a.getAttribute('href')||''))a.remove();});}
document.addEventListener('DOMContentLoaded',()=>{clean();new MutationObserver(clean).observe(document.body,{childList:true,subtree:true});});
})();
document.addEventListener('DOMContentLoaded',()=>{const css=document.createElement('link');css.rel='stylesheet';css.href='/mobile-navigation.css?v=20261206-organization-nav-v4';document.head.append(css);const script=document.createElement('script');script.src='/mobile-navigation.js?v=20261206-organization-nav-v4';document.head.append(script);});

// Site-wide signed-in feedback entry point.
document.addEventListener('DOMContentLoaded',()=>{
 const stylesheet=document.createElement('link');stylesheet.rel='stylesheet';stylesheet.href='/site-feedback.css?v=20261112-whatsapp';document.head.append(stylesheet);
 const script=document.createElement('script');script.src='/site-feedback.js?v=20261112-whatsapp';document.head.append(script);
});

// Keep identity controls visible before allowing top navigation to overflow.
document.addEventListener('DOMContentLoaded',()=>{
 const watched=new WeakSet();let scheduled=false;
 const fit=()=>{scheduled=false;for(const header of document.querySelectorAll('.profile-topbar,.home-topbar')){header.classList.remove('is-nav-collapsed');if(window.innerWidth<=760)continue;const rect=header.getBoundingClientRect(),style=getComputedStyle(header),right=rect.right-parseFloat(style.paddingRight||0);const identity=header.querySelector('#flight-account,.topbar-right');const clipped=header.scrollWidth>header.clientWidth+2||identity&&identity.getBoundingClientRect().right>right+2;header.classList.toggle('is-nav-collapsed',Boolean(clipped))}};
 const queue=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(fit)}};
 const resize=new ResizeObserver(queue),watch=()=>{for(const header of document.querySelectorAll('.profile-topbar,.home-topbar'))if(!watched.has(header)){watched.add(header);resize.observe(header);new MutationObserver(queue).observe(header,{childList:true,subtree:true,characterData:true})}queue()};
 watch();new MutationObserver(watch).observe(document.body,{childList:true});window.addEventListener('resize',queue);
});

(() => {if (!document.querySelector('script[data-has-session-policy]')) {const script=document.createElement('script');script.src='/session-activity.js?v=20261110-aal2';script.dataset.hasSessionPolicy='1';document.head.append(script);}})();

