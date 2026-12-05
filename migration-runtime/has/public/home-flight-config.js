(() => {



 function aircraftOptions(value,groups=[]){
  return groups.map(group=>group.types.map(type=>'<option value="'+esc(type)+'"></option>').join('')).join('');
 }
 function bindAircraftFields(container){
  container.querySelectorAll('input[name=aircraftType]').forEach(input=>{
   input.onfocus=()=>input.select?.();
   input.oninput=()=>input.setCustomValidity?.('');
   input.onchange=()=>{input.value=input.value.trim().replace(/\s+/g,' ').toUpperCase();input.setCustomValidity?.('');};
  });
 }
  const baseFlight = value => String(value || '').trim().replace(/\s*\([AD]\)$/i, '').trim().toUpperCase();
  const sameFlight = pair => !!baseFlight(pair.inbound?.flightNo) && baseFlight(pair.inbound?.flightNo) === baseFlight(pair.outbound?.flightNo);
  const shownFlight = (pair, leg) => baseFlight(pair[leg]?.flightNo) + (sameFlight(pair) ? '(' + (leg === 'inbound' ? 'A' : 'D') + ')' : '');
  function refreshFlightLabels(section) {
    const pair = Object.fromEntries(['inbound','outbound'].map(leg => [leg, {flightNo: section.querySelector('[data-leg="'+leg+'"] [name=flightNo]').value}]));
    for (const leg of ['inbound','outbound']) {
      const input = section.querySelector('[data-leg="'+leg+'"] [name=flightNo]');
      input.value = shownFlight(pair, leg);
      const label = input.parentElement.querySelector('span');
      if (label && label.textContent.startsWith('Flight number')) label.textContent = 'Flight number' + (sameFlight(pair) ? ' ('+(leg === 'inbound' ? 'A' : 'D')+')' : '');
    }
  }

  const panel = document.getElementById('home-flight-panel');
  if (!panel) return;
  const $ = id => document.getElementById(id);
  const weekdays = ['M', 'T', 'W', 'TH', 'F', 'SA', 'SU'];
  let data, dirty = false, saving = false, generation = 0, shownScope = '';
  const transient = response => [502,503,504].includes(response.status);
  async function responseData(response, savingSchedule = false) {
    let body;
    try { body = await response.json(); }
    catch {
      throw Error(savingSchedule
        ? 'The server could not confirm the save. Your changes are kept. Reload saved to check before saving again.'
        : 'The schedule service is temporarily unavailable. Click Reload saved to retry.');
    }
    if (!response.ok) throw Error(body.error || (savingSchedule ? 'Unable to save the flight schedule.' : 'Flight configuration is unavailable.'));
    return body;
  }
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  function selectedAccount() {
    try {
      const header = JSON.parse(window.workspaceHeaders?.()['X-Workspace-Account'] || 'null');
      if (header?.station && header?.account) return { station: String(header.station).toUpperCase(), account: String(header.account).toUpperCase() };
    } catch {}
    const uid = window.firebase?.auth?.().currentUser?.uid;
    if (!uid) return null;
    try {
      const saved = JSON.parse(sessionStorage.getItem('workspace-account:' + uid) || 'null');
      const scope = saved?.station && saved?.account ? saved : window.workspaceProfile?.profile;
      return scope?.station && scope?.account ? { station: String(scope.station).toUpperCase(), account: String(scope.account).toUpperCase() } : null;
    } catch { return null; }
  }
  function summary() {
    const pairs = [...panel.querySelectorAll('[data-pair-id]')];
    let arrivals = 0, departures = 0;
    for (const pair of pairs) {
      const count = leg => pair.querySelectorAll('[data-leg="' + leg + '"] input:checked').length;
      arrivals += count('inbound'); departures += count('outbound');
    }
    $('home-flight-arrivals').textContent = arrivals;
    $('home-flight-departures').textContent = departures;
  }
  function days(name, selected) {
    return weekdays.map((day, index) => `<label title="${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][index]}" class="${(selected || []).includes(index + 1) ? 'is-on' : ''}"><input type="checkbox" aria-label="${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][index]}" value="${index + 1}" ${(selected || []).includes(index + 1) ? 'checked' : ''}>${day}</label>`).join('');
  }
  function pairMarkup(pair, scope) {
    pair={...pair,id:pair.id||crypto.randomUUID()};
    const station = pair.station || scope?.station || '';
    const account = pair.account || scope?.account || '';
    const leg = (name, label) => `<div class="home-flight-leg-row" data-leg="${name}"><input name="flightNo" value="${esc(shownFlight(pair, name))}" maxlength="14" aria-label="${label} flight number" placeholder="${name === 'inbound' ? 'No arrival flight' : 'No departure flight'}"><label class="flight-clock"><span>${name==='inbound'?'STA':'STD'}</span><input type="text" inputmode="numeric" name="time" value="${esc(pair[name]?.time??pair[name]?.standardTime??'')}" placeholder="HH:MM" maxlength="5" pattern="([01][0-9]|2[0-3]):?[0-5][0-9]" aria-label="${name==='inbound'?'STA':'STD'}"></label><label class="flight-aircraft"><span title="Aircraft type">A/C</span><input name="aircraftType" value="${esc(pair[name]?.aircraftType||'')}" list="aircraft-${esc(pair.id)}-${name}" maxlength="40" autocomplete="off" placeholder="Search or enter A/C" aria-label="${label} aircraft type"><datalist id="aircraft-${esc(pair.id)}-${name}">${aircraftOptions(pair[name]?.aircraftType,data?.aircraftTypes)}</datalist></label><span class="home-flight-leg" data-kind="${name}">${label}</span><div class="home-flight-days" role="group" aria-label="${label} days">${days(name, pair[name]?.days)}</div></div>`;
    return `<section class="home-flight-pair" data-pair-id="${esc(pair.id || crypto.randomUUID())}" data-station="${esc(station)}" data-account="${esc(account)}"><button type="button" data-remove-pair>Remove</button>${leg('inbound', 'Arrival')}${leg('outbound', 'Departure')}</section>`;
  }
  function bind() {
 bindAircraftFields(panel);
 panel.querySelectorAll('[name=flightNo]').forEach(input => input.onblur = () => refreshFlightLabels(input.closest('[data-pair-id]')));
 panel.querySelectorAll('[name=time]').forEach(input=>input.onblur=()=>{input.value=input.value.trim().replace(/^(\d{2})(\d{2})$/,'$1:$2');});

    panel.querySelectorAll('[data-remove-pair]').forEach(button => button.onclick = () => { button.closest('[data-pair-id]').remove(); dirty = true; summary(); });
    panel.querySelectorAll('.home-flight-days input').forEach(input => input.onchange = () => { input.parentElement.classList.toggle('is-on', input.checked); input.closest('.is-missing-days')?.classList.remove('is-missing-days'); });
    summary();
  }
  function setEditable(editable) {
    panel.querySelectorAll('input,select,button').forEach(control => { if (control.id !== 'home-flight-reload') control.disabled = !editable; });
    $('home-flight-reload').disabled = false;
  }
  async function load() {
    const run = ++generation;
    const user = window.firebase?.auth?.().currentUser;
    const scope = selectedAccount();
    if (!user || !scope?.station || !scope?.account) { if (!user) panel.hidden = true; return; }
    if (dirty && shownScope && shownScope !== scope.station + '/' + scope.account && !confirm('Discard unsaved schedule changes for the previous account?')) return;
    const query = '?' + new URLSearchParams({ station: scope.station, account: scope.account });
    try {
      const url = (window.MU_API_BASE || location.origin).replace(/\/$/, '') + '/has-pbb-api/dashboard/config' + query;
      const options = { cache: 'no-store', headers: { Authorization: 'Bearer ' + await user.getIdToken(), ...(window.workspaceHeaders?.() || {}) } };
      let response;
      for (let attempt = 0; attempt < 3; attempt++) {
        response = await fetch(url, options);
        if (run !== generation) return;
        if (!transient(response) || attempt === 2) break;
        $('home-flight-status').textContent = 'Reconnecting to the schedule service…';
        await new Promise(resolve => setTimeout(resolve, (attempt + 1) * 700));
        if (run !== generation) return;
      }
      if (run !== generation) return;
      if (response.status === 401 || response.status === 403) {
        panel.hidden = true;
        data = undefined;
        $('home-flight-pairs').replaceChildren();
        summary();
        $('home-flight-account').textContent = scope.station + ' / ' + scope.account;
        setEditable(false);
        $('home-flight-status').textContent = response.status === 401
          ? 'Your sign-in needs verification. Sign in again, then reload this schedule.'
          : 'Your account does not have permission to view Flight Configuration. Contact your administrator.';
        return;
      }
      const body = await responseData(response);
      data = body;
      confirmButton.textContent='Confirm next season';confirmButton.title=body.season?.start||'';confirmButton.hidden=!body.season||body.season.days>7;
      const pairs = (body.pairs || []).filter(pair => String(pair.station || scope.station).toUpperCase() === scope.station && String(pair.account || scope.account).toUpperCase() === scope.account);
      $('home-flight-account').textContent = scope.station + ' / ' + scope.account;
      $('home-flight-pairs').innerHTML = pairs.map(pair => pairMarkup(pair, scope)).join('');
      shownScope = scope.station + '/' + scope.account;
      dirty = false;
      bind();
      panel.hidden = false;
      setEditable(body.readOnly !== true);
      $('home-flight-status').textContent = pairs.length ? 'Saved schedule loaded. Leave an unused Arrival or Departure blank.' : 'No schedules configured. Add a flight schedule to begin.';
    } catch (error) {
      if (run !== generation) return;
      panel.hidden = false;
      setEditable(false);
      $('home-flight-status').textContent = error.message;
    }
  }
  $('home-flight-add').onclick = () => {
    const scope = selectedAccount() || {};
    $('home-flight-pairs').insertAdjacentHTML('beforeend', pairMarkup({ station: scope.station, account: scope.account }, scope));
    dirty = true; bind();
    const added = $('home-flight-pairs').lastElementChild;
    added?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    added?.querySelector('[name=flightNo]')?.focus({ preventScroll: true });
    $('home-flight-status').textContent = 'Enter the flight number, time and operating days (M–SU), then Save schedule.';
  };
  $('home-flight-form').oninput = () => { dirty = true; summary(); };
  $('home-flight-reload').onclick = () => { if (!dirty || confirm('Discard unsaved schedule changes?')) load(); };
  const confirmButton=document.createElement('button');confirmButton.type='submit';confirmButton.textContent='Save & confirm next season';confirmButton.dataset.confirmSeason='true';confirmButton.hidden=true;confirmButton.className=$('home-flight-save').className;confirmButton.style.cssText='border:1px solid #bad2ec;border-radius:10px;background:#edf5ff;color:#245581;padding:9px 14px;font:inherit;font-size:12px;cursor:pointer';$('home-flight-save').after(confirmButton);
 $('home-flight-form').onsubmit = async event => {
    event.preventDefault();
    if (saving || !data) return;
    for(const input of panel.querySelectorAll('input[name=aircraftType]')){input.onchange?.();if(input.checkValidity&&!input.checkValidity()){input.reportValidity?.();return;}}
    panel.querySelectorAll('.is-missing-days').forEach(row => row.classList.remove('is-missing-days'));
    const incomplete = [...panel.querySelectorAll('.home-flight-leg-row')].find(row => {
      const hasFlight = !!baseFlight(row.querySelector('[name=flightNo]').value), hasDays = !!row.querySelector('.home-flight-days input:checked');
      return hasFlight !== hasDays;
    });
    if (incomplete) {
      const missingDays = !incomplete.querySelector('.home-flight-days input:checked');
      incomplete.classList.add('is-missing-days');
      incomplete.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      if (!missingDays) incomplete.querySelector('[name=flightNo]').focus();
      $('home-flight-status').textContent = missingDays ? 'Choose at least one operating day (M–SU) for ' + baseFlight(incomplete.querySelector('[name=flightNo]').value) + '.' : 'Enter a flight number for the highlighted operating days.';
      return;
    }
    const scope = selectedAccount();
    if (!scope) return;
    const pairs = [...panel.querySelectorAll('[data-pair-id]')].map(section => ({
      id: section.dataset.pairId, station: scope.station, account: scope.account,
      ...Object.fromEntries(['inbound', 'outbound'].map(leg => {
        const field = section.querySelector('[data-leg="' + leg + '"]');
        return [leg, { flightNo: field.querySelector('[name="flightNo"]').value, time:field.querySelector('[name=time]').value, aircraftType:field.querySelector('[name=aircraftType]').value, days: [...field.querySelectorAll('input:checked')].map(input => Number(input.value)) }];
      })),
    }));
    saving = true; setEditable(false);
    try {
      const query = '?' + new URLSearchParams({ station: scope.station, account: scope.account });
      const user = firebase.auth().currentUser;
      const response = await fetch((window.MU_API_BASE || location.origin).replace(/\/$/, '') + '/has-pbb-api/dashboard/config' + query, { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + await user.getIdToken(), 'Content-Type': 'application/json', ...(window.workspaceHeaders?.() || {}) }, body: JSON.stringify({ revision: data.revision, confirmSeason:event.submitter?.dataset.confirmSeason?data.season?.id:undefined, pairs }) });
      const body = await responseData(response, true);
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
    window.addEventListener('workspace-profile', () => load());
  }
  boot();
})();
