(() => {
window.MU_API_BASE=location.origin;
const scrollbarStyle=document.createElement('link');scrollbarStyle.rel='stylesheet';scrollbarStyle.href='/ui-scrollbars.css?v=20261110-hidden-tracks-v1';document.head.append(scrollbarStyle);
const baseFetch=window.fetch.bind(window);let redirecting=false;
window.fetch=async(input,options)=>{const response=await baseFetch(input,options);try{const url=new URL(typeof input==='string'?input:input.url,location.href);if(response.status===401&&url.origin===location.origin&&/\/[a-z-]+-api(?:\/|$)/.test(url.pathname)&&!url.pathname.startsWith('/auth-api')&&!redirecting){redirecting=true;location.replace('/has-login.html?next='+encodeURIComponent(location.pathname+location.search));}}catch{}return response;};
function clean(){document.querySelectorAll('a[href]').forEach(a=>{if(a.matches('header a.home-brand,header a.profile-brand,header a.has-brand,header a.flight-brand,header a.brand')){a.setAttribute('href','/home');a.hidden=false;return;}if(/^\/(?:briefing|schedule|read-sign|flights)(?:[.\/?#]|$)/i.test(a.getAttribute('href')||''))a.remove();});}
document.addEventListener('DOMContentLoaded',()=>{clean();new MutationObserver(clean).observe(document.body,{childList:true,subtree:true});});
})();
document.addEventListener('DOMContentLoaded',()=>{const css=document.createElement('link');css.rel='stylesheet';css.href='/mobile-navigation.css?v=20261109-global-v1';document.head.append(css);const script=document.createElement('script');script.src='/mobile-navigation.js?v=20261109-global-v1';document.head.append(script);});

// Site-wide signed-in feedback entry point.
document.addEventListener('DOMContentLoaded',()=>{
 const stylesheet=document.createElement('link');stylesheet.rel='stylesheet';stylesheet.href='/site-feedback.css?v=20261110';document.head.append(stylesheet);
 const script=document.createElement('script');script.src='/site-feedback.js?v=20261110';document.head.append(script);
});
