import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

test('home flight configuration follows the selected account and hides when editing is denied', async () => {
  const html = fs.readFileSync('migration-runtime/has/public/home.html', 'utf8');
  assert.match(html, /id="home-flight-panel"/);
  assert.match(html, /home-flight-config\.js\?v=20261202-aircraft-select/);
  assert.doesNotMatch(html, /id="home-flight-accounts"/);
  const { window, document } = parseHTML(html);
  const requests = [];
  const user = { getIdToken: async () => 'token' };
  window.firebase = { apps: [1], auth: () => ({ currentUser: user, onAuthStateChanged(cb) { cb(user); } }) };
  window.workspaceHeaders = () => ({ 'X-Workspace-Account': JSON.stringify({ station: 'LAX', account: 'CZ' }) });
  window.workspaceAccountReady = true;
  window.fetch = async url => {
    requests.push(String(url));
    if (String(url).includes('account=CZ')) return { ok: true, status: 200, json: async () => ({ revision: 2, scopes: [{ station: 'LAX', account: 'CZ' }], pairs: [{ id: 'pair-1', station: 'LAX', account: 'CZ', inbound: { flightNo: 'MU583', aircraftType: 'B777-300ER', days: [1, 2, 3, 4, 5, 6, 7] }, outbound: { flightNo: 'MU586', days: [1, 2, 3, 4, 5, 6, 7] }, opsArrivalSpotter: true }] }) };
    return { ok: false, status: 403, json: async () => ({ error: 'Dashboard access denied.' }) };
  };
  const context = { window, document, location: { origin: 'https://has-station.com' }, firebase: window.firebase, fetch: window.fetch, URLSearchParams, confirm: () => true, setTimeout, clearTimeout, crypto: { randomUUID: () => 'new-pair' } };
  vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/home-flight-config.js', 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  assert.match(requests[0], /\/has-pbb-api\/dashboard\/config\?station=LAX&account=CZ/);
  assert.equal(document.getElementById('home-flight-panel').hidden, false);
  assert.equal(document.getElementById('home-flight-account').textContent, 'LAX / CZ');
  assert.equal(document.querySelector('[data-leg="inbound"] [name="flightNo"]').value, 'MU583');
  assert.equal(document.querySelector('[data-leg="inbound"] select[name="aircraftType"]').value, 'B777-300ER');
  window.workspaceHeaders = () => ({ 'X-Workspace-Account': JSON.stringify({ station: 'LAX', account: 'QR' }) });
  window.dispatchEvent(new window.Event('workspace-account-ready'));
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  assert.match(requests.at(-1), /account=QR/);
  assert.equal(document.getElementById('home-flight-panel').hidden, true);
});
