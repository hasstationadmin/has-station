(()=>{
 const css=document.createElement('link');css.rel='stylesheet';css.href='/top-navigation.css?v=20261130-safety-report';document.head.append(css);
 const groups=[['Week & Month',[['DA','da'],['WWH','wwh'],['RECHARGE','rechargeable']]],['General',[['Terrific Ten','terrific'],['Expense','expense']]],['Safety',[['Incident Report','investigation']]],['HR',[['COS','cos'],['PAF','paf'],['Record of Discussion','discussion']]]];
 const arrow='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>';
 const setHidden=(node,value)=>{if(node&&node.hidden!==value)node.hidden=value;};
 let context=window.hasReportContext,profile=window.workspaceProfile?.profile;
 const safetyRole=()=>String((window.hasPreviewProfile||profile)?.position||'').trim().toLowerCase()==='safety advocate';
 const qaRole=()=>String((window.hasPreviewProfile||profile)?.position||'').trim().toLowerCase()==='quality assurance manager & project coordinator';
 const visible=node=>!!node&&!node.hidden&&getComputedStyle(node).display!=='none';
 function sync(){document.documentElement.toggleAttribute('data-safety-report-hidden',safetyRole());document.documentElement.toggleAttribute('data-qa-home-role',qaRole());for(const nav of document.querySelectorAll('.top-nav')){
  for(const group of nav.querySelectorAll('[data-report-group]')){
   for(const link of group.querySelectorAll('[data-report-kind]'))setHidden(link,!context?.permissions?.[link.dataset.reportKind]);
   setHidden(group,![...group.querySelectorAll('[data-report-kind]')].some(link=>!link.hidden));
  }
  const report=nav.querySelector('[data-top-report]');setHidden(report,safetyRole()||![...nav.querySelectorAll('[data-report-group]')].some(node=>!node.hidden));
  const admin=nav.querySelector('[data-top-admin]');if(admin){const source=admin.querySelector('[data-department="hr"]'),request=admin.querySelector('[data-top-request]'),audit=admin.querySelector('[data-top-audit]');setHidden(request,!profile?.canViewForm);setHidden(audit,source?.hidden!==false||!profile?.navigationAdmin);setHidden(admin,qaRole()||![...admin.querySelectorAll('.glass-nav-panel>a')].some(visible));}
  const qa=nav.querySelector('[data-top-qa]');if(qa){const access=window.qaNavigationAccess,source=qa.querySelector('[data-department="qa"]'),flights=qa.querySelector('[data-top-qa-flight]');setHidden(flights,access?.canViewFlightSchedule!==true);if(access)setHidden(source,access.canView!==true);setHidden(qa,source.hidden&&flights.hidden);const current=/\/(?:has\/)?qa(?:\.html)?$/i.test(location.pathname),flightActive=current&&location.hash==='#flight-schedule';for(const [node,selected] of [[qa.querySelector('summary'),current],[flights,flightActive],[source,current&&!flightActive]]){if(selected){if(node.getAttribute('aria-current')!=='page')node.setAttribute('aria-current','page');}else if(node.hasAttribute('aria-current'))node.removeAttribute('aria-current');}}
 }}
 function positionQa(menu){const panel=menu.querySelector('.glass-nav-panel');if(matchMedia('(max-width:760px)').matches)panel.style.top=(menu.querySelector('summary').getBoundingClientRect().bottom+8)+'px';else panel.style.removeProperty('top');}
 function mount(){for(const nav of document.querySelectorAll('.top-nav')){
  if(nav.hasAttribute('data-glass-menus'))continue;nav.dataset.glassMenus='';
  const home=nav.querySelector('a[href="/home"]'),source=nav.querySelector('[data-department="hr"]');
  const report=document.createElement('details');report.className='glass-nav-menu';report.dataset.topReport='';report.hidden=true;
  report.innerHTML='<summary>Report<span class="glass-down" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></svg></span></summary><div class="glass-nav-panel">'+groups.map(([name,items])=>'<details class="glass-nav-sub" data-report-group hidden><summary>'+name+arrow+'</summary><div class="glass-nav-panel glass-nav-flyout">'+items.map(([label,kind])=>'<a href="/has-report?kind='+kind+'" data-report-kind="'+kind+'" data-report-access hidden>'+label+'</a>').join('')+'</div></details>').join('')+'</div>';
  if(home)home.after(report);else nav.prepend(report);
  if(source){const wrapper=document.createElement('details');wrapper.className='glass-nav-menu';wrapper.dataset.topAdmin='';source.before(wrapper);wrapper.innerHTML='<summary>Admin<span class="glass-down" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></svg></span></summary><div class="glass-nav-panel"><a href="/has-form" data-top-request hidden>Request</a></div>';source.textContent='People & Access';source.dataset.departmentHref='/admin#account';if(source.hasAttribute('href'))source.href='/admin#account';source.removeAttribute('aria-current');wrapper.querySelector('.glass-nav-panel').append(source);const audit=document.createElement('a');audit.href='/admin#admin';audit.textContent='Admin';audit.dataset.topAudit='';audit.hidden=true;wrapper.querySelector('.glass-nav-panel').append(audit);const employee=nav.querySelector('[data-employee-nav]');if(employee)wrapper.after(employee);}
  const qaSource=nav.querySelector('[data-department="qa"]');if(qaSource){const wrapper=document.createElement('details');wrapper.className='glass-nav-menu';wrapper.dataset.topQa='';wrapper.hidden=true;qaSource.before(wrapper);wrapper.innerHTML='<summary aria-expanded="false">QA<span class="glass-down" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></svg></span></summary><div class="glass-nav-panel"><a href="/QA#flight-schedule" data-top-qa-flight hidden>Flight Schedule</a></div>';qaSource.textContent='PBB';qaSource.removeAttribute('aria-current');wrapper.querySelector('.glass-nav-panel').append(qaSource);wrapper.addEventListener('click',event=>{if(event.target.closest('a'))wrapper.open=false;});}
  for(const details of nav.querySelectorAll('.glass-nav-menu,.glass-nav-sub')){
   details.querySelector('summary').addEventListener('click',event=>{if(event.detail>0&&matchMedia('(min-width:761px)').matches){event.preventDefault();details.open=true;}});
   details.addEventListener('toggle',()=>{if(details.open&&details.hasAttribute('data-top-qa'))positionQa(details);details.querySelector('summary').setAttribute('aria-expanded',String(details.open));if(details.open)for(const other of details.parentElement.children)if(other!==details&&other.tagName==='DETAILS')other.open=false;});
   details.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse'&&matchMedia('(min-width:761px)').matches)details.open=true;});
   details.addEventListener('pointerleave',event=>{if(event.pointerType==='mouse'&&!details.contains(document.activeElement))details.open=false;});
  }
 }
 sync();}
 new MutationObserver(records=>{if(records.some(r=>r.type==='childList'))mount();else sync();}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-home-role-preview']});
 document.addEventListener('click',event=>{for(const menu of document.querySelectorAll('.glass-nav-menu[open]'))if(!menu.contains(event.target))menu.open=false;});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'){const current=document.activeElement.closest?.('details[open]');if(current?.classList.contains('glass-nav-sub')){current.open=false;current.querySelector('summary').focus();}else for(const menu of document.querySelectorAll('.glass-nav-menu[open]')){menu.open=false;menu.querySelector('summary').focus();}}});
 window.addEventListener('resize',()=>{for(const menu of document.querySelectorAll('[data-top-qa][open]'))positionQa(menu);});window.addEventListener('qa-navigation-access',sync);window.addEventListener('hashchange',sync);
 window.addEventListener('has-report-context',event=>{context=event.detail;sync();});window.addEventListener('workspace-profile',event=>{profile=event.detail?.profile;sync();});
 window.addEventListener('has-preview-profile',sync);
 function start(){mount();if(!document.querySelector('script[src*="has-report-access.js"]')){const script=document.createElement('script');script.src='/has-report-access.js?v=20261128-top-navigation';document.head.append(script);}}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();



