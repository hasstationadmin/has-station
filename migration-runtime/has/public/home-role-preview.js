(() => {
  const auth = window.firebase?.apps?.length && firebase.auth();
  if (!auth || window.hasRolePreviewLoaded) return;
  window.hasRolePreviewLoaded = true;
  const storageKey = 'has-role-preview';
  const page = document.body.dataset.workspacePage;
  const currentPage = location.pathname.replace(/^\/(?:has\/)?|\.html$/g, '');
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
  document.body.append(selector, notice, previewHome);

  const previewPages = new Set([
    'home', 'admin', 'account-settings', 'approval-workflow', 'attendance-request',
    'attendance', 'briefing', 'has-checklist', 'has-form', 'has-pbb',
    'has-pbb-dashboard', 'has-report', 'has-report-dashboard', 'hr', 'info',
    'my-approvals', 'profile', 'qa', 'read-sign', 'schedule', 'uniform'
  ]);
  const customRules = {
    briefing: '/briefing-api/page-permissions',
    qa: '/has-pbb-api/dashboard/qa-permissions',
    'has-pbb-dashboard': '/has-pbb-api/dashboard/page-permissions'
  };
  let roles = [], pageRules = {}, hidden = new Set(), read;
  let active = sessionStorage.getItem(storageKey) !== null;
  function setActive(value) {
    active = value;
    document.body.toggleAttribute('data-role-preview-active', active);
  }
  setActive(active);

  function permitsPage(destination, url, role) {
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
    if (destination === 'has-pbb') return Promise.resolve();
    return read(customRules[destination] || '/has-page-api/' + destination + '/permissions')
      .then(rule => { pageRules[destination] = rule; });
  }

  async function interceptNavigation(event) {
    if (!active) return;
    const link = event.target.closest('a[href]');
    if (event.target.closest('.home-role-preview, .home-role-preview-back')) return;
    if (event.type === 'keydown' && event.key === 'Enter' && link) return;
    if (event.type === 'click' && link?.matches('[data-mobile-view]') && link.hash) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type !== 'click' || !link || !selector.value) return;
    const url = new URL(link.href, location.href);
    const destination = url.pathname.replace(/^\/(?:has\/)?|\.html$/g, '');
    if (url.origin !== location.origin || !previewPages.has(destination)) return;
    const role = selector.value;
    try {
      await readRule(destination);
      if (selector.value !== role) return;
      if (permitsPage(destination, url, role)) {
        location.assign(url.href);
      } else {
        notice.textContent = 'Preview as ' + role + ' · This page is unavailable for this role';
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
    const preview = roles.find(row => row.role === selector.value);
    hidden = new Set();
    if (preview) {
      const { role, permissions, accountAccess, canViewForm } = preview;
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
      if (!report || !['da','wwh','recharge','dashboard','hrSafety'].some(key => permissions['report.' + key])) hidden.add('report');
      if (hidden.has('report') || permissions['home.reports'] === false) hidden.add('reports');
      if (!['Supervisor', 'Business Manager'].includes(role)) hidden.add('admin');
      notice.textContent = 'Preview as ' + role + (hidden.has('home') ? ' · Home access restricted' : hidden.has('account') ? ' · Account unavailable for this role' : ' · Read-only page preview');
    }
    setActive(Boolean(preview));
    const accessible = !preview || permitsPage(currentPage, new URL(location.href), preview.role);
    document.body.toggleAttribute('data-role-preview-denied', !accessible);
    previewHome.hidden = !preview || currentPage === 'home';
    if (!accessible) notice.textContent = 'Preview as ' + preview.role + ' · This page is unavailable for this role';
    document.body.dataset.homeRolePreview = [...hidden].join(' ');
    notice.hidden = !preview;
  }

  selector.addEventListener('change', () => {
    if (selector.value) sessionStorage.setItem(storageKey, selector.value);
    else {
      sessionStorage.removeItem(storageKey);
      sessionStorage.removeItem(storageKey + '-account');
    }
    showPreview();
  });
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
        const response = await fetch(path, {cache:'no-store', headers:{Authorization:'Bearer ' + token}});
        if (!response.ok) throw Error('Role preview unavailable');
        return response.json();
      };
      const matrix = await read('/role-permissions-api');
      const pages = new Set(['home', 'has-report', 'has-form']);
      if (active && previewPages.has(currentPage)) pages.add(currentPage);
      await Promise.all([...pages].map(readRule));
      if (auth.currentUser !== user) return;
      roles = matrix.roles;
      selector.replaceChildren(new Option('View as role', ''), ...roles.map(row => new Option(row.role, row.role)));
      selector.value = sessionStorage.getItem(storageKey) || '';
      if (!selector.value) sessionStorage.removeItem(storageKey);
      showPreview();
      selector.hidden = false;
    } catch {
      if (active) {
        notice.textContent = 'Role preview could not load. Return to Home to retry.';
        notice.hidden = false;
        previewHome.hidden = false;
      }
    }
  });
})();
