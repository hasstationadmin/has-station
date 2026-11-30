(() => {
 function mount(){
  if(document.querySelector('.mobile-home-bottom-nav')||/(?:^|\/)(?:has-login|login|register|reset-password)(?:\.html)?\/?$/.test(location.pathname))return;
  const svg=paths=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
  const nav=document.createElement('nav');nav.className='mobile-home-bottom-nav';nav.setAttribute('aria-label','Mobile navigation');
  const items=[['/home','Home',svg('<path d="m3 11 9-8 9 8v10h-6v-7H9v7H3z"/>')],['/home#emergency','EPN',"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\"><path d=\"M7 17v-5a5 5 0 0 1 10 0v5Z\" fill=\"#d51b24\" stroke=\"#d51b24\" stroke-width=\"1.2\"/><path d=\"M6 17h12a1 1 0 0 1 1 1v2H5v-2a1 1 0 0 1 1-1Z\" fill=\"#ac1520\"/><path d=\"M4 20h16v2H4Z\" fill=\"#292929\"/><path d=\"M12 1v3M5 3l2 3M1 8l3 1M1 14l3-.5M19 3l-2 3M23 8l-3 1M23 14l-3-.5\" fill=\"none\" stroke=\"#d51b24\" stroke-width=\"1.5\" stroke-linecap=\"round\"/></svg>"],['/home#workspace','Workspace',svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>')],['/profile','Profile',svg('<circle cx="12" cy="7" r="4"/><path d="M4 21v-2c0-8 16-8 16 0v2Z"/>')]];
  const active=/\/(?:has\/)?profile(?:\.html)?\/?$/.test(location.pathname)?'Profile':'Workspace';
  for(const [href,label,icon] of items){const link=document.createElement('a');link.href=href;link.innerHTML=icon+'<span>'+label+'</span>';if(label==='EPN'){link.dataset.mobileEpn='';link.hidden=true;}if(label===active)link.setAttribute('aria-current','page');nav.append(link);}
  document.body.classList.add('station-mobile-navigation');document.body.append(nav);
  const epn=nav.querySelector('[data-mobile-epn]');
  const sync=context=>{epn.hidden=context?.canEpn!==true||Boolean(context?.error);};
  sync(window.hasReportContext);
  window.addEventListener('has-report-context',event=>sync(event.detail));
  window.addEventListener('workspace-account-ready',()=>{epn.hidden=true;});
  if(!window.hasReportRequest&&!document.querySelector('script[src*="has-report-access.js"]')){
    const script=document.createElement('script');script.src='/has-report-access.js?v=20261129-epn';document.head.append(script);
  }
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
