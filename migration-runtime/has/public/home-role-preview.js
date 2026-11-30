(() => {
  const auth = window.firebase?.apps?.length && firebase.auth();
  if (!auth || window.hasRolePreviewLoaded) return;
  window.hasRolePreviewLoaded = true;
  const storageKey = 'has-role-preview',employeeKey='has-employee-preview';let employee=null,employeeRows=[];
  const clearEmployee=()=>{const uid=auth.currentUser?.uid,backup=sessionStorage.getItem(employeeKey+'-workspace');sessionStorage.removeItem(employeeKey);sessionStorage.removeItem(employeeKey+'-workspace');if(uid){if(backup)sessionStorage.setItem('workspace-account:'+uid,backup);else sessionStorage.removeItem('workspace-account:'+uid)}};
  const page = document.body.dataset.workspacePage;
  const currentPage = location.pathname.replace(/^\/(?:has\/)?|\.html$/gi, '').toLowerCase();
  const previewHome = document.createElement('a');
  previewHome.className = 'home-role-preview-back';
  previewHome.href = '/home';
  previewHome.textContent = 'Preview home';
  previewHome.hidden = true;

  const selector = document.createElement('select');
  selector.className = 'home-role-preview';
  selector.setAttribute('aria-label', 'Preview as a role');
  selector.hidden = true;
  const notice = document.createElement('p');
  notice.className = 'home-role-preview-notice';
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  const employeeButton=document.createElement('button');employeeButton.type='button';employeeButton.className='home-employee-preview';employeeButton.textContent='Employee view';employeeButton.hidden=true;
  const employeeExit=document.createElement('button');employeeExit.type='button';employeeExit.className='home-employee-exit';employeeExit.textContent='Exit employee view';employeeExit.hidden=!sessionStorage.getItem(employeeKey);employeeExit.onclick=()=>{clearEmployee();location.reload()};
  const employeeDialog=document.createElement('dialog');employeeDialog.className='home-employee-preview-dialog';employeeDialog.innerHTML='<header><strong>Employee view</strong><button type="button" aria-label="Close employee picker">×</button></header><input type="search" placeholder="Search employee name" aria-label="Search employee name"><div class="home-employee-preview-list"></div>';
  employeeDialog.querySelector('header button').onclick=()=>employeeDialog.close();
  const renderEmployees=()=>{const query=employeeDialog.querySelector('input').value.trim().toLowerCase(),list=employeeDialog.querySelector('.home-employee-preview-list');list.replaceChildren();for(const row of employeeRows.filter(row=>[row.name,row.nickname,row.role,row.station,row.account].join(' ').toLowerCase().includes(query))){const button=document.createElement('button');button.type='button';const name=document.createElement('strong'),info=document.createElement('small');name.textContent=row.name;info.textContent=row.role+' · '+row.station+' / '+row.account+(row.disabled?' · Disabled':'');button.append(name,info);button.onclick=()=>{const uid=auth.currentUser.uid;if(!sessionStorage.getItem(employeeKey))sessionStorage.setItem(employeeKey+'-workspace',sessionStorage.getItem('workspace-account:'+uid)||'');sessionStorage.setItem(employeeKey,row.id);sessionStorage.removeItem(storageKey);sessionStorage.removeItem('workspace-account:'+uid);location.reload()};list.append(button)}};
  employeeDialog.querySelector('input').oninput=renderEmployees;employeeButton.onclick=()=>{renderEmployees();employeeDialog.showModal();employeeDialog.querySelector('input').focus()};
  const tools=document.createElement('div');tools.className='home-preview-toolbar';tools.hidden=true;const toolsToggle=document.createElement('button');toolsToggle.type='button';toolsToggle.className='home-preview-toggle';toolsToggle.textContent='View ▾';toolsToggle.setAttribute('aria-expanded','false');const quickExit=document.createElement('button');quickExit.type='button';quickExit.className='home-preview-quick-exit';quickExit.textContent='×';quickExit.title='Exit preview';quickExit.setAttribute('aria-label','Exit preview');quickExit.hidden=true;quickExit.onclick=()=>{clearEmployee();sessionStorage.removeItem(storageKey);location.reload()};const toolsPanel=document.createElement('div');toolsPanel.className='home-preview-menu';toolsPanel.hidden=true;toolsPanel.append(selector,employeeButton,notice,previewHome,employeeExit);tools.append(toolsToggle,quickExit,toolsPanel);document.body.append(tools,employeeDialog);toolsToggle.onclick=()=>{toolsPanel.hidden=!toolsPanel.hidden;toolsToggle.setAttribute('aria-expanded',String(!toolsPanel.hidden))};document.addEventListener('click',event=>{if(!event.target.closest('.home-preview-toolbar')){toolsPanel.hidden=true;toolsToggle.setAttribute('aria-expanded','false')}});document.addEventListener('keydown',event=>{if(event.key==='Escape'){toolsPanel.hidden=true;toolsToggle.setAttribute('aria-expanded','false')}});

  const previewPages = new Set([
    'home', 'organization', 'admin', 'account-settings', 'approval-workflow', 'attendance-request',
    'attendance', 'briefing', 'has-checklist', 'has-form', 'has-pbb',
    'has-pbb-dashboard', 'has-report', 'has-report-dashboard', 'hr', 'info',
    'my-approvals', 'profile', 'qa', 'read-sign', 'schedule', 'uniform', 'finance', 'finance/report-center', 'finance-report-center', 'employee'
  ]);
  const customRules = {
    briefing: '/briefing-api/page-permissions',
    qa: '/has-pbb-api/dashboard/qa-permissions',
    'has-pbb-dashboard': '/has-pbb-api/dashboard/page-permissions'
  };
  let roles = [], pageRules = {}, hidden = new Set(), read;
  let active = sessionStorage.getItem(storageKey) !== null||Boolean(sessionStorage.getItem(employeeKey));
  function setActive(value) {
    active = value;quickExit.hidden=!active;toolsToggle.textContent=active?'Preview ▾':'View ▾';
    document.body.toggleAttribute('data-role-preview-active', active);
  }
  setActive(active);

  // Preview controls remain interactive; API writes never leave the browser.
  const previewFetch=window.fetch.bind(window);
  window.fetch=(input,options={})=>{
    const method=String(options.method||(typeof input==='object'&&input.method)||'GET').toUpperCase();
    if(active&&!['GET','HEAD','OPTIONS'].includes(method)){
      const url=new URL(typeof input==='string'?input:input.url,location.href);
      if(url.origin===location.origin&&/\/[a-z-]+-api(?:\/|$)/.test(url.pathname))return Promise.resolve(new Response(JSON.stringify({error:'Preview is read-only. Exit preview to save changes.'}),{status:403,headers:{'Content-Type':'application/json'}}));
    }
    return previewFetch(input,options);
  };


  const frontlineRoles = new Set(['Agent', 'Lead']);
  const managementPages = /^(?:admin|hr|employees?|qa|reports?|has-report(?:-dashboard)?|finance(?:-report-center|\/report-center)?)$/i;
  function permitsPage(destination, url, role) {
    if (frontlineRoles.has(role) && managementPages.test(destination)) return false;
    if (['Agent', 'Lead'].includes(role) && /^(?:has-form|request|my-approvals)$/i.test(destination)) return false;
    const rule = pageRules[destination];
    if (rule?.restricted && !rule.roles.includes(role)) return false;
    if (destination === 'has-pbb' && hidden.has('pbb')) return false;
    if (['has-form', 'my-approvals'].includes(destination) && hidden.has('form')) return false;
    if (['admin', 'hr'].includes(destination) && hidden.has('admin')) return false;
    if (['has-report', 'has-report-dashboard'].includes(destination) && hidden.has('report')) return false;
    const kind = url.searchParams.get('kind');
    return destination !== 'has-report' || !['da', 'wwh', 'rechargeable'].includes(kind) || !hidden.has(kind);
  }

  function readRule(destination) {
    if(destination==='organization'){const allowed=!employee?.disabled;pageRules[destination]={restricted:!allowed,roles:allowed?[employee?.role||selector.value]:[]};return Promise.resolve();}
    if(destination==='employee'){const allowed=Boolean(employee&&!employee.disabled&&employee.permissions?.['employee.access']);pageRules[destination]={restricted:!allowed,roles:allowed?[employee.role]:[]};return Promise.resolve();}
    if(['finance','finance/report-center','finance-report-center'].includes(destination)){const allowed=Boolean(employee&&!employee.disabled&&employee.permissions?.['finance.access']);pageRules[destination]={restricted:!allowed,roles:allowed?[employee.role]:[]};return Promise.resolve();}
    if (destination === 'has-pbb') return Promise.resolve();
    return read(customRules[destination] || '/has-page-api/' + destination + '/permissions')
      .then(rule => { pageRules[destination] = rule; });
  }

  async function interceptNavigation(event) {
    if (!active) return;
    if(event.target.closest('.guided-tour-card,.guided-tour-replay'))return;
    if(event.target.closest('.department-rh select,.department-rh-account'))return;
    // Selecting a Jet Bridge account only loads its view; business actions remain blocked.
    if(event.target.closest('.has-account-confirm [data-confirm-selector],.has-account-confirm [data-confirm-account]'))return;
    if(employee&&event.target.closest('.employee-person-button,[data-employee-tab],#employee-search'))return;
    if(employee&&document.body.classList.contains('finance-page')&&event.target.closest('.finance-account-row,.finance-station,.finance-week-button,.finance-report-tabs button,.finance-download,.finance-text-button,.finance-dialog-close,[data-finance-filter],[data-month-step],#finance-week-all,#finance-account-search,#finance-month'))return;
    if(event.type==='submit'){event.preventDefault();return;}
    const link = event.target.closest('a[href]');
    if(!link)return;
    if (event.target.closest('.home-preview-toolbar,.home-role-preview, .home-role-preview-back,.home-employee-preview,.home-employee-exit,.home-employee-preview-dialog,summary,.mu-pilot-mobile-tab,.mu-pilot-mobile-shade'+(employee?',.workspace-account':''))) return;
    if (event.type === 'keydown' && event.key === 'Enter' && link) return;
    if (event.type === 'click' && link?.matches('[data-mobile-view]') && link.hash) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type !== 'click' || !link || !(employee||selector.value)) return;
    const url = new URL(link.href, location.href);
    const destination = url.pathname.replace(/^\/(?:has\/)?|\.html$/gi, '').toLowerCase();
    if (url.origin !== location.origin || !previewPages.has(destination)) return;
    const role = employee?.role||selector.value;
    try {
      await readRule(destination);
      if ((employee?.role||selector.value) !== role) return;
      if (permitsPage(destination, url, role)) {
        location.assign(url.href);
      } else {
        notice.textContent = 'Preview as ' + (employee?employee.name+' · ':'')+role + ' · This page is unavailable for this role';
      }
    } catch {
      notice.textContent = 'Page access could not be checked';
    }
  }
  for (const event of ['click', 'auxclick', 'contextmenu', 'submit', 'change', 'keydown', 'beforeinput', 'drop', 'paste']) {
    window.addEventListener(event, e => {
      if (event === 'keydown' && !['Enter', ' '].includes(e.key)) return;
      interceptNavigation(e);
    }, true);
  }
  function showPreview() {
    if(sessionStorage.getItem(employeeKey)&&!employee){setActive(true);employeeExit.hidden=false;notice.hidden=false;notice.textContent='Loading employee view…';return;}
    const preview = employee||roles.find(row => row.role === selector.value);
    hidden = new Set();
    if (preview) {
      const { role, permissions, accountAccess, canViewForm } = preview;const displayName=employee?employee.name+' · '+role:role;
      const pageAllowed = page => !pageRules[page]?.restricted || pageRules[page].roles.includes(role);
      const accountValue = document.querySelector('.workspace-account select')?.value;
      if (accountValue && page === 'home') sessionStorage.setItem(storageKey + '-account', accountValue);
      const account = JSON.parse(accountValue || sessionStorage.getItem(storageKey + '-account') || 'null');
      const accountAllowed = accountAccess.mode !== 'selected' || accountAccess.accounts.some(
        scope => scope.station === account?.station && scope.account === account?.account
      );
      if (!pageAllowed('home')) hidden.add('home');
      if (!accountAllowed) hidden.add('account');
      if (!accountAllowed || permissions['home.pbb'] === false) hidden.add('pbb');
      if (!accountAllowed || !canViewForm || !pageAllowed('has-form')) hidden.add('form');
      if (hidden.has('form') || permissions['home.approvals'] === false) hidden.add('approvals');
      if (permissions['home.updates'] === false) hidden.add('updates');
      const report = accountAllowed && pageAllowed('has-report');
      for (const [kind, key] of [['da','da'], ['wwh','wwh'], ['rechargeable','recharge']]) {
        if (!report || !permissions['report.' + key]) hidden.add(kind);
      }
      if (!report || !['da','wwh','recharge','dashboard','hrSafety','expense','terrific','incident','investigation','cos','paf','discussion'].some(key => permissions['report.' + key])) hidden.add('report');
      if (hidden.has('report') || permissions['home.reports'] === false) hidden.add('reports');
      if (permissions['admin.access']===false || permissions['admin.access']!==true&&!['Supervisor', 'Business Manager'].includes(role)) hidden.add('admin');
      if (frontlineRoles.has(role)) {
        hidden.add('management');
        if (role === 'Supervisor') hidden.delete('form');
        else hidden.add('form');
        if (hidden.has('form')) hidden.add('approvals');
      }
      notice.textContent = 'Preview as ' + displayName + (hidden.has('home') ? ' · Home access restricted' : hidden.has('account') ? ' · Account unavailable for this role' : ' · Read-only page preview');
    }
    setActive(Boolean(preview));
    const accessible = !preview || permitsPage(currentPage, new URL(location.href), preview.role);
    document.body.toggleAttribute('data-role-preview-denied', !accessible);
    previewHome.hidden = !preview || currentPage === 'home';
    if (!accessible) notice.textContent = 'Preview as ' + (employee?employee.name+' · ':'')+preview.role + ' · This page is unavailable for this role';
    document.body.dataset.homeRolePreview = [...hidden].join(' ');
    window.hasPreviewProfile = preview ? {position:preview.role} : null;
    window.dispatchEvent(new CustomEvent('has-preview-profile', {detail:window.hasPreviewProfile}));
    notice.hidden = !preview;
  }

  selector.addEventListener('change', () => {
    if(sessionStorage.getItem(employeeKey)){clearEmployee();if(selector.value)sessionStorage.setItem(storageKey,selector.value);else sessionStorage.removeItem(storageKey);location.reload();return;}
    if (selector.value) sessionStorage.setItem(storageKey, selector.value);
    else {
      sessionStorage.removeItem(storageKey);
      sessionStorage.removeItem(storageKey + '-account');
    }
    showPreview();
  });
  window.addEventListener('workspace-account-ready',showPreview);
  function resetUnauthorizedPreview() {
    for (const key of [employeeKey, employeeKey+'-workspace', storageKey, storageKey+'-account']) sessionStorage.removeItem(key);
    employee=null;employeeRows=[];roles=[];selector.value='';
    employeeButton.hidden=true;employeeExit.hidden=true;tools.hidden=true;
    showPreview();
  }
  window.addEventListener('has-preview-reset',resetUnauthorizedPreview);
  auth.onAuthStateChanged(async user => {
    selector.hidden = true;
    roles = [];
    if (!user) {
      sessionStorage.removeItem(storageKey);
      sessionStorage.removeItem(storageKey + '-account');
      showPreview();
      return;
    }
    try {
      const token = await user.getIdToken();
      read = async path => {
        const response = await fetch(path, {cache:'no-store', headers:{Authorization:'Bearer ' + token,'X-HAS-Employee-Preview':''}});
        if (!response.ok) throw Object.assign(Error('Role preview unavailable'),{status:response.status});
        return response.json();
      };
      let matrix;
      try { matrix=await read('/role-permissions-api'); }
      catch(error) { if(error.status===403&&auth.currentUser===user)resetUnauthorizedPreview();throw error; }
      try{const result=await read('/employee-preview-api');employeeRows=result.employees;employeeButton.hidden=false;const id=sessionStorage.getItem(employeeKey);if(id){employee=await read('/employee-preview-api/'+encodeURIComponent(id));employeeButton.textContent='Employee: '+employee.name;employeeButton.title=employee.name+' · '+employee.role;employeeExit.hidden=false}}catch{if(sessionStorage.getItem(employeeKey))employeeExit.hidden=false}
      const pages = new Set(['home', 'has-report', 'has-form']);
      if (active && previewPages.has(currentPage)) pages.add(currentPage);
      await Promise.all([...pages].map(readRule));
      if (auth.currentUser !== user) return;
      roles = matrix.roles;
      selector.replaceChildren(new Option('View as role', ''), ...roles.map(row => new Option(row.role, row.role)));
      selector.value = sessionStorage.getItem(storageKey) || '';
      if (!selector.value) sessionStorage.removeItem(storageKey);
      showPreview();
      selector.hidden = false;tools.hidden=false;employeeExit.hidden=!sessionStorage.getItem(employeeKey);
    } catch {
      if (active) {
        notice.textContent = 'Role preview could not load. Return to Home to retry.';
        notice.hidden = false;
        previewHome.hidden = false;
      }
    }
  });
})();
