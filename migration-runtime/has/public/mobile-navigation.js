(() => {
 function mount(){
  if(document.querySelector('.mobile-home-bottom-nav')||/(?:^|\/)(?:has-login|login|register|reset-password)(?:\.html)?\/?$/.test(location.pathname))return;
  const svg=paths=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
  const nav=document.createElement('nav');nav.className='mobile-home-bottom-nav';nav.setAttribute('aria-label','Mobile navigation');
  const items=[['/home','Home',svg('<path d="m3 11 9-8 9 8v10h-6v-7H9v7H3z"/>')],['/home#workspace','Workspace',svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>')],['/profile','Profile',svg('<circle cx="12" cy="7" r="4"/><path d="M4 21v-2c0-8 16-8 16 0v2Z"/>')]];
  const active=/\/(?:has\/)?profile(?:\.html)?\/?$/.test(location.pathname)?'Profile':'Workspace';
  for(const [href,label,icon] of items){const link=document.createElement('a');link.href=href;link.innerHTML=icon+'<span>'+label+'</span>';if(label===active)link.setAttribute('aria-current','page');nav.append(link);}
  document.body.classList.add('station-mobile-navigation');document.body.append(nav);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
