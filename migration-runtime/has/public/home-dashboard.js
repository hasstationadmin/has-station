(() => {
  // Desktop Home: the PBB dashboard shows under the Home cards. It is the dashboard page's own code, so
  // the numbers, permissions and editing stay the same; people without dashboard access see nothing here.
  const main = document.querySelector('.home-main'), desktop = matchMedia('(min-width:761px)');
  if (!main || !window.firebase?.apps?.length) return;
  const styles = ['/has-pbb.css?v=20261208-training-dashboard', '/qa-flight-schedule.css?v=20261202-controls', '/has/pbb-coverage.css?v=20261224-ops-rings', '/has/pbb-day-flights.css?v=20261224-direct', '/has/date-range-picker.css?v=20261218-range'];
  const scripts = ['/has-network.js?v=20261024-direct-api', '/service-common.js?v=coverage-review', '/download-filename.js', '/has/dashboard-charge.js?v=20261219-ring-text', '/has/date-range-picker.js?v=20261218-range', '/has/pbb-day-flights.js?v=20261224-direct', '/has/has-pbb-dashboard.js?v=20261224-no-tow'];
  // Previews as another role or employee are read-only pictures of Home; the dashboard would show the owner's own data.
  const previewing = () => document.body.hasAttribute('data-role-preview-active');
  // The account chosen at the top of the page comes up first; the dashboard's own buttons still reach the others.
  let started = false;
  const pick = scope => { if (scope?.station && scope?.account) document.body.dataset.pbbScope = String(new URLSearchParams({station: scope.station, account: scope.account})); };
  const chosen = () => { try { return JSON.parse(window.workspaceHeaders?.()['X-Workspace-Account'] || 'null'); } catch { return null; } };
  function start() {
    if (started || !desktop.matches || previewing()) return;
    started = true; pick(chosen());
    // Before the page's last stylesheets, so the Home and theme rules keep their order.
    const theme = document.querySelector('link[href^="/home.css"]');
    for (const href of [...styles].reverse()) { const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = href; theme.after(link); }
    const section = document.createElement('section');
    section.className = 'home-dashboard has-coverage-main'; section.hidden = true; section.setAttribute('aria-label', 'PBB dashboard');
    section.innerHTML = '<header class="has-page-intro"><span class="eyebrow">JET BRIDGE OPERATIONS</span><h1>PBB coverage</h1></header><p id="has-status" role="status" aria-live="polite">Checking access…</p><section id="dashboard-panel" hidden><form id="dashboard-form" class="has-form"><label hidden>Station<select id="dashboard-station"></select></label><label hidden>Account<select id="dashboard-account"></select></label><label>Start date<input type="date" id="dashboard-start" required></label><label>End date<input type="date" id="dashboard-end" required></label><div><button class="primary">Refresh</button></div></form><div id="dashboard-results"></div></section>';
    main.querySelector('.page-footer').before(section);
    document.body.classList.add('pbb-dashboard-workspace', 'qa-workspace');
    document.body.dataset.pbbMode = 'dashboard';
    const panel = section.querySelector('#dashboard-panel');
    const show = () => { section.hidden = panel.hidden || previewing(); };
    new MutationObserver(show).observe(panel, {attributes: true, attributeFilter: ['hidden']});
    new MutationObserver(show).observe(document.body, {attributes: true, attributeFilter: ['data-role-preview-active']});
    for (const src of scripts) { const script = document.createElement('script'); script.src = src; script.async = false; document.head.append(script); }
  }
  // Wait for the account list, so the dashboard loads once; without one it opens on all accounts.
  const begin = () => { if (firebase.auth().currentUser) start(); };
  window.addEventListener('workspace-account-ready', ({detail}) => {
    if (!started) { begin(); return; }
    pick(detail.scope); window.dispatchEvent(new CustomEvent('has-pbb-dashboard-scope'));
  });
  if (window.workspaceAccountReady) begin();
  setTimeout(begin, 6000);
  desktop.addEventListener('change', begin);
})();
