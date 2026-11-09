(() => {
  const panel = document.getElementById('home-flight-panel');
  if (!panel) return;
  const $ = id => document.getElementById(id);
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  let data, dirty = false, saving = false, generation = 0;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  function selectedAccount() {
    try { return JSON.parse(window.workspaceHeaders?.()['X-Workspace-Account'] || 'null'); }
    catch { return null; }
  }
  function summary() {
    const pairs = [...panel.querySelectorAll('[data-pair-id]')];
    let arrivals = 0, departures = 0;
    for (const pair of pairs) {
      const count = leg => pair.querySelectorAll('[data-leg="' + leg + '"] input:checked').length;
      const inbound = count('inbound'), outbound = count('outbound');
      arrivals += inbound; departures += outbound;
      for (const leg of ['inbound', 'outbound']) pair.querySelector('[data-leg="' + leg + '"] .home-flight-frequency').textContent = count(leg) + ' / week';
    }
    $('home-flight-arrivals').textContent = arrivals;
    $('home-flight-departures').textContent = departures;
    $('home-flight-accounts').textContent = new Set(pairs.map(pair => pair.dataset.station + '/' + pair.dataset.account).filter(value => value !== '/')).size;
  }
  function pairMarkup(pair, scope) {
    const station = pair.station || scope?.station || '';
    const account = pair.account || scope?.account || '';
    const leg = (name, label) => `<fieldset data-leg="${name}"><legend><span class="home-flight-leg" data-kind="${name}">${label}</span> <span class="home-flight-frequency">${(pair[name]?.days || []).length} / week</span></legend><label>Flight number<input name="flightNo" value="${esc(pair[name]?.flightNo || '')}" required maxlength="7" placeholder="${name === 'inbound' ? 'MU583' : 'MU586'}"></label><div class="home-flight-days" role="group" aria-label="${label} days">${weekdays.map((day, index) => `<label><input type="checkbox" value="${index + 1}" ${(pair[name]?.days || []).includes(index + 1) ? 'checked' : ''}>${day}</label>`).join('')}</div></fieldset>`;
    return `<section class="home-flight-pair" data-pair-id="${esc(pair.id || crypto.randomUUID())}" data-station="${esc(station)}" data-account="${esc(account)}"><button type="button" data-remove-pair>Remove</button>${leg('inbound', 'Arrival')}${leg('outbound', 'Departure')}<label class="home-flight-spotter"><input type="checkbox" name="opsArrivalSpotter" ${pair.opsArrivalSpotter ? 'checked' : ''}> LAX/OPS doing arrival spotter</label></section>`;
  }
  function bind() {
    panel.querySelectorAll('[data-remove-pair]').forEach(button => button.onclick = () => { button.closest('[data-pair-id]').remove(); dirty = true; summary(); });
    summary();
  }
  function setEditable(editable) {
    panel.querySelectorAll('input,button').forEach(control => { if (control.id !== 'home-flight-reload') control.disabled = !editable; });
    $('home-flight-reload').disabled = false;
  }
  async function load() {
    const run = ++generation;
    const user = window.firebase?.auth?.().currentUser;
    if (!user) { panel.hidden = true; return; }
    const scope = selectedAccount();
    const query = scope?.station && scope?.account ? '?' + new URLSearchParams({ station: scope.station, account: scope.account }) : '';
    try {
      const response = await fetch((window.MU_API_BASE || location.origin).replace(/\/$/, '') + '/has-pbb-api/dashboard/config' + query, { cache: 'no-store', headers: { Authorization: 'Bearer ' + await user.getIdToken(), ...(window.workspaceHeaders?.() || {}) } });
      if (run !== generation) return;
      if (response.status === 401 || response.status === 403) { panel.hidden = true; return; }
      const body = await response.json();
      if (!response.ok) throw Error(body.error || 'Flight configuration is unavailable.');
      data = body;
      const account = body.scopes?.[0] || scope || {};
      $('home-flight-account').textContent = account.station && account.account ? account.station + ' / ' + account.account : '';
      $('home-flight-pairs').innerHTML = (body.pairs || []).map(pair => pairMarkup(pair, account)).join('');
      dirty = false;
      bind();
      panel.hidden = false;
      setEditable(body.readOnly !== true);
      $('home-flight-status').textContent = body.pairs?.length ? 'Saved schedule loaded.' : 'No schedules configured. Add a flight pair to begin.';
    } catch (error) {
      if (run !== generation) return;
      panel.hidden = false;
      setEditable(false);
      $('home-flight-status').textContent = error.message;
    }
  }
  $('home-flight-add').onclick = () => {
    const scope = data?.scopes?.[0] || selectedAccount() || {};
    $('home-flight-pairs').insertAdjacentHTML('beforeend', pairMarkup({ station: scope.station, account: scope.account }, scope));
    dirty = true; bind();
  };
  $('home-flight-form').oninput = () => { dirty = true; summary(); };
  $('home-flight-reload').onclick = () => { if (!dirty || confirm('Discard unsaved schedule changes?')) load(); };
  $('home-flight-form').onsubmit = async event => {
    event.preventDefault();
    if (saving || !data) return;
    const scope = data.scopes?.[0] || selectedAccount() || {};
    const pairs = [...panel.querySelectorAll('[data-pair-id]')].map(section => ({
      id: section.dataset.pairId, station: section.dataset.station || scope.station, account: section.dataset.account || scope.account,
      opsArrivalSpotter: section.querySelector('[name="opsArrivalSpotter"]').checked,
      ...Object.fromEntries(['inbound', 'outbound'].map(leg => {
        const field = section.querySelector('[data-leg="' + leg + '"]');
        return [leg, { flightNo: field.querySelector('[name="flightNo"]').value, days: [...field.querySelectorAll('input:checked')].map(input => Number(input.value)) }];
      })),
    }));
    saving = true; setEditable(false);
    try {
      const query = scope.station && scope.account ? '?' + new URLSearchParams({ station: scope.station, account: scope.account }) : '';
      const user = firebase.auth().currentUser;
      const response = await fetch((window.MU_API_BASE || location.origin).replace(/\/$/, '') + '/has-pbb-api/dashboard/config' + query, { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + await user.getIdToken(), 'Content-Type': 'application/json', ...(window.workspaceHeaders?.() || {}) }, body: JSON.stringify({ revision: data.revision, pairs }) });
      const body = await response.json();
      if (!response.ok) throw Error(body.error || 'Unable to save the flight schedule.');
      dirty = false;
      $('home-flight-status').textContent = 'Flight schedule saved.';
      await load();
    } catch (error) { $('home-flight-status').textContent = error.message; setEditable(true); }
    finally { saving = false; }
  };
  function boot() {
    if (!window.firebase?.apps?.length || !firebase.auth) return setTimeout(boot, 200);
    firebase.auth().onAuthStateChanged(() => load());
    window.addEventListener('workspace-account-ready', () => load());
  }
  boot();
})();
