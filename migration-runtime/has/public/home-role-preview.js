(() => {
  const auth = window.firebase?.apps?.length && firebase.auth();
  const frame = document.querySelector('.app-frame');
  if (!auth || !frame || document.body.dataset.workspacePage !== 'home') return;

  const selector = document.createElement('select');
  selector.className = 'home-role-preview';
  selector.setAttribute('aria-label', 'Preview home as a role');
  selector.hidden = true;
  const notice = document.createElement('p');
  notice.className = 'home-role-preview-notice';
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  document.body.append(selector, notice);

  let roles = [], pageRules = {};
  function showPreview() {
    const preview = roles.find(row => row.role === selector.value);
    const hidden = new Set();
    if (preview) {
      const { role, permissions, accountAccess, canViewForm } = preview;
      const pageAllowed = page => !pageRules[page]?.restricted || pageRules[page].roles.includes(role);
      const account = JSON.parse(document.querySelector('.workspace-account select')?.value || 'null');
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
      notice.textContent = 'Preview as ' + role + (hidden.has('home') ? ' · Home access restricted' : hidden.has('account') ? ' · Account unavailable for this role' : ' · Read only');
    }
    frame.inert = Boolean(preview);
    document.body.dataset.homeRolePreview = [...hidden].join(' ');
    notice.hidden = !preview;
  }

  selector.addEventListener('change', showPreview);
  auth.onAuthStateChanged(async user => {
    selector.hidden = true;
    roles = [];
    showPreview();
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const read = async path => {
        const response = await fetch(path, {cache:'no-store', headers:{Authorization:'Bearer ' + token}});
        if (!response.ok) throw Error('Role preview unavailable');
        return response.json();
      };
      const matrix = await read('/role-permissions-api');
      const pages = ['home','has-report','has-form'];
      const rules = await Promise.all(pages.map(page => read('/has-page-api/' + page + '/permissions')));
      if (auth.currentUser !== user) return;
      pageRules = Object.fromEntries(pages.map((page,index) => [page,rules[index]]));
      roles = matrix.roles;
      selector.replaceChildren(new Option('View as role', ''), ...roles.map(row => new Option(row.role, row.role)));
      selector.hidden = false;
    } catch {
      selector.hidden = true;
    }
  });
})();
