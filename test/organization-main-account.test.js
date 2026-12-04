import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Database from 'better-sqlite3';
import express from 'express';
const require = createRequire(import.meta.url);
const model = require('../migration-runtime/has/public/organization-model.js');
const { createEmployeeStore } = require('../migration-runtime/has/server/employees.js');
const { registerOrganization } = require('../migration-runtime/has/server/employeeOrganization.js');
const access = { mode: 'admin', employeeId: 'owner', isServerOwner: true };
const seed = () => [
  { id: 'gm', name: 'General Manager', position: 'General Manager', station: 'LAX', account: 'OPS' },
  { id: 'owner', name: 'Lake', position: 'Business Manager', station: 'LAX', account: 'OPS', reportsTo: 'gm', loginId: 'lake@mu.com', email: 'personal@example.com', companyEmail: 'lake@example.com', pbbId: '123', pbbExpiry: '2030-01-01', attach: true, detach: true, spotter: true },
  { id: 'report', name: 'Direct report', position: 'Supervisor', station: 'LAX', account: 'OPS', reportsTo: 'owner' },
  { id: 'new-person', name: 'New manager', position: 'Business Manager', station: 'LAX', account: 'MU', reportsTo: 'gm' },
].map(row => ({ attach: false, detach: false, spotter: false, ...row }));

test('Main Account move leaves a blank position and its team in the old account', () => {
  const rows = seed();
  const plan = model.mainAccountPlan('owner', { account: 'MU', station: 'LAX', additionalAccounts: [] }, access, rows, 'vacancy');
  const moved = plan.employees.find(row => row.id === 'owner');
  const vacant = plan.employees.find(row => row.id === 'vacancy');
  assert.equal(moved.account, 'MU');
  assert.equal(moved.loginId, 'lake@mu.com');
  assert.equal(moved.pbbId, '123');
  assert.equal(vacant.account, 'OPS');
  assert.equal(vacant.position, 'Business Manager');
  assert.equal(vacant.name, '');
  for (const key of ['loginId', 'email', 'companyEmail', 'pbbId', 'discordId']) assert.equal(vacant[key], '');
  assert.equal(vacant.attach, false);
  assert.equal(vacant.createdForOrganization, true);
  assert.equal(plan.employees.find(row => row.id === 'report').reportsTo, 'vacancy');
  assert.equal(plan.employees.find(row => row.id === 'report').account, 'OPS');
  assert.equal(plan.employees.find(row => row.id === 'gm').reportsTo, undefined);
  assert.equal(plan.employees.find(row => row.id === 'new-person').name, 'New manager');
  const assigned = model.assignmentPlan('vacancy', 'new-person', access, plan.employees);
  assert.equal(assigned.employees.some(row => row.id === 'vacancy'), false);
  assert.equal(assigned.employees.find(row => row.id === 'new-person').account, 'OPS');
  assert.equal(assigned.employees.find(row => row.id === 'report').reportsTo, 'new-person');
});

test('Main Account move fills an existing vacancy and retains both teams in their own accounts', () => {
  const rows = [...seed(), { id: 'target', name: '', position: 'Business Manager', station: 'LAX', account: 'MU', reportsTo: 'gm', createdForOrganization: true }, { id: 'mu-report', name: 'MU report', position: 'Supervisor', station: 'LAX', account: 'MU', reportsTo: 'target' }];
  const plan = model.mainAccountPlan('owner', { station: 'LAX', account: 'MU', additionalAccounts: [{ station: 'LAX', account: 'MU' }] }, access, rows, 'vacancy');
  assert.equal(plan.employees.some(row => row.id === 'target'), false);
  assert.equal(plan.employees.find(row => row.id === 'mu-report').reportsTo, 'owner');
  assert.equal(plan.employees.find(row => row.id === 'report').reportsTo, 'vacancy');
  assert.equal(plan.employees.find(row => row.id === 'owner').additionalAccounts.length, 0);
  const returned = model.mainAccountPlan('owner', { station: 'LAX', account: 'OPS' }, access, plan.employees, 'mu-vacancy');
  assert.equal(returned.employees.filter(row => row.createdForOrganization && row.account === 'OPS').length, 0);
  assert.equal(returned.employees.find(row => row.id === 'report').reportsTo, 'owner');
});

test('Main Account moves remain admin-only and cannot create reporting cycles or cross stations', () => {
  const rows = seed();
  assert.throws(() => model.mainAccountPlan('owner', { station: 'LAX', account: 'MU' }, { mode: 'business-manager', employeeId: 'gm' }, rows, 'vacancy'), /administrator/);
  assert.throws(() => model.mainAccountPlan('owner', { station: 'SFO', account: 'MU' }, access, rows, 'vacancy'), /station/);
  assert.throws(() => model.mainAccountPlan('owner', { station: 'LAX', account: 'MU', reportsTo: 'owner' }, access, rows, 'vacancy'), /themselves/);
});

test('HTTP save moves the employee, persists a credential-free vacancy, and supports assigning its replacement', async t => {
  const db = new Database(':memory:'); t.after(() => db.close());
  const store = createEmployeeStore(db, { seed: seed(), importCatalog: false });
  db.prepare('INSERT OR IGNORE INTO employee_account_groups VALUES(?,?)').run('LAX', 'MU');
  const app = express(); app.use(express.json());
  app.use((req, res, next) => { req.employeeAdmin = { uid: 'owner-auth', email: 'lake@mu.com' }; req.employeeAccess = access; next(); });
  registerOrganization(app, { store, accessFor: () => access, scopedView: data => data, onChange() {}, firebaseDirectory: {} });
  db.prepare('INSERT INTO employee_reporting VALUES(?,?)').run('owner', 'gm');
  db.prepare('INSERT INTO employee_reporting VALUES(?,?)').run('report', 'owner');
  db.prepare('INSERT INTO employee_reporting VALUES(?,?)').run('new-person', 'gm');
  db.exec('CREATE TABLE employee_accounts(uid TEXT PRIMARY KEY,employee_id TEXT,provider TEXT,created TEXT)');
  db.prepare('INSERT INTO employee_accounts VALUES(?,?,?,?)').run('owner-auth', 'owner', 'password', 'now');
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/employee-admin-api/organization';
  const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const revision = store.get().revision;
  const response = await post('', { id: 'owner', revision, changes: { station: 'LAX', account: 'MU', additionalAccounts: [] } });
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  const vacant = result.employees.find(row => row.createdForOrganization && row.account === 'OPS');
  assert.ok(vacant);
  assert.equal(vacant.name, '');
  assert.equal(result.employees.find(row => row.id === 'report').reportsTo, vacant.id);
  assert.equal(db.prepare('SELECT manager_id FROM employee_reporting WHERE employee_id=?').get('report').manager_id, vacant.id);
  assert.equal(store.get().employees.find(row => row.id === 'owner').loginId, 'lake@mu.com');
  assert.equal(store.get().employees.find(row => row.id === vacant.id).loginId, '');
  assert.equal(db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get('owner-auth').employee_id, 'owner');
  // A dialog opened before the move can still save its own edits; the move is kept.
  assert.equal((await post('', { id: 'owner', revision, changes: { nickname: 'Lake N' } })).status, 200);
  assert.equal(store.get().employees.find(row => row.id === 'owner').account, 'MU');
  assert.equal(store.get().employees.filter(row => !row.name).length, 1);
  const assigned = await post('/assign', { id: vacant.id, employeeId: 'new-person', revision: store.get().revision });
  const after = await assigned.json();
  assert.equal(assigned.status, 200, JSON.stringify(after));
  assert.equal(after.employees.some(row => row.id === vacant.id), false);
  assert.equal(after.employees.find(row => row.id === 'report').reportsTo, 'new-person');
});
