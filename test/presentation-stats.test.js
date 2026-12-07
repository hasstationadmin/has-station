import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createPresentationStats, registerPresentationStats } = require('../migration-runtime/has/server/presentationStats');

const NOW = Date.parse('2026-12-07T20:00:00Z');
const DAY = 86400000;
const iso = ms => new Date(ms).toISOString();

function fixture() {
  const ep = new Database(':memory:'), pk = new Database(':memory:'), pbb = new Database(':memory:');
  ep.exec('CREATE TABLE admin_directory_snapshot(id INTEGER PRIMARY KEY,data TEXT,synced_at INTEGER);CREATE TABLE employee_accounts(uid TEXT PRIMARY KEY,employee_id TEXT,provider TEXT,created_at TEXT)');
  ep.prepare('INSERT INTO admin_directory_snapshot VALUES(1,?,?)').run(JSON.stringify([
    { uid: 'a', email: 'a@x.test', createdAt: iso(NOW - 40 * DAY), lastSignInTime: iso(NOW - 2 * 3600000) },
    { uid: 'b', email: 'b@x.test', createdAt: iso(NOW - 20 * DAY), lastSignInTime: null },
    { uid: 'c', email: 'c@x.test', createdAt: iso(NOW - 3 * DAY), lastSignInTime: null },
    { uid: 'd', email: 'd@x.test', createdAt: iso(NOW - 100 * DAY), lastSignInTime: iso(NOW - 60 * DAY) },
    { uid: 'off', email: 'off@x.test', disabled: true, lastSignInTime: iso(NOW) },
  ]), NOW);
  ep.prepare('INSERT INTO employee_accounts VALUES(?,?,?,?)').run('a', 'e1', 'password', '');
  pk.exec('CREATE TABLE passkey_audit(id INTEGER PRIMARY KEY,uid TEXT,action TEXT,actor TEXT,at INTEGER);CREATE TABLE passkey_credentials(id TEXT PRIMARY KEY,uid TEXT,last_used INTEGER)');
  pk.prepare('INSERT INTO passkey_audit(uid,action,actor,at) VALUES(?,?,?,?)').run('b', 'passkey_login', 'b', NOW - 5 * DAY);
  pk.prepare('INSERT INTO passkey_audit(uid,action,actor,at) VALUES(?,?,?,?)').run('c', 'passkey_removed', 'c', NOW - DAY);
  pbb.exec(`CREATE TABLE employee_pbb_history(id INTEGER PRIMARY KEY,record_id TEXT,reset_token TEXT,employee_id TEXT,role TEXT,station TEXT,account TEXT,at TEXT,bridge TEXT,operation TEXT,gate TEXT,flight TEXT);
    CREATE TABLE has_pbb_records(id TEXT PRIMARY KEY,station TEXT,account TEXT,date TEXT,flight TEXT,bridge TEXT,data TEXT,pdf BLOB)`);
  const h = pbb.prepare('INSERT INTO employee_pbb_history(record_id,reset_token,employee_id,role,station,account,at) VALUES(?,?,?,?,?,?,?)');
  h.run('r1', '', 'e1', 'driver', 'LAX', 'MU', iso(NOW - DAY));
  h.run('r1', '', 'e2', 'spotter', 'LAX', 'MU', iso(NOW - DAY));
  h.run('r1', 'reset', 'e1', 'driver', 'LAX', 'MU', iso(NOW - 3600000));
  h.run('r2', '', 'e3', 'driver', 'SFO', 'MU', iso(NOW - 45 * DAY));
  const r = pbb.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)');
  r.run('t1', 'LAX', 'MU', '2026-12-07', 'MU577', '1', JSON.stringify({ completedAt: iso(NOW) }));
  r.run('t2', 'LAX', 'MU', '2026-12-07', 'MU586', '1', JSON.stringify({}));
  r.run('t3', 'SFO', 'MU', '2026-12-06', 'MU589', '1', JSON.stringify({ completedAt: iso(NOW - DAY) }));
  const people = [{ id: 'e1', station: 'LAX' }, { id: 'e2', station: 'LAX', loginId: 'b@x.test' }, { id: 'e3', station: 'sfo', email: 'c@x.test' }];
  const employees = { db: ep, get: () => ({ employees: people }) };
  return { stats: createPresentationStats({ employees, passkeys: { db: pk }, pbbDb: pbb, now: () => NOW }), employees, pk, pbb };
}

test('presentation figures count registered, used-once and active accounts by station without identities', () => {
  const { stats } = fixture();
  const { users } = stats.snapshot();
  assert.deepEqual({ ...users, byStation: undefined, growth: undefined, directorySyncedAt: undefined }, { registered: 4, usedOnce: 3, neverUsed: 1, active24h: 1, active7d: 2, active30d: 2, byStation: undefined, growth: undefined, directorySyncedAt: undefined });
  assert.deepEqual(users.byStation, [
    { station: 'LAX', registered: 2, usedOnce: 2, active7d: 2 },
    { station: 'SFO', registered: 1, usedOnce: 0, active7d: 0 },
    { station: 'Unassigned', registered: 1, usedOnce: 1, active7d: 0 },
  ]);
  assert.equal(users.growth.length, 12);
  assert.equal(users.growth.at(-1).registered, 4);
  assert.ok(!JSON.stringify(stats.snapshot()).includes('@'));
});

test('PBB figures count each checklist cycle once and report today per station', () => {
  const { pbb } = fixture().stats.snapshot();
  assert.equal(pbb.total, 3);
  assert.equal(pbb.people, 3);
  assert.equal(pbb.last30d, 2);
  assert.deepEqual(pbb.byStation.map(({ station, total, last30d }) => ({ station, total, last30d })), [{ station: 'LAX', total: 2, last30d: 2 }, { station: 'SFO', total: 1, last30d: 0 }]);
  assert.equal(pbb.daily.length, 30);
  assert.equal(pbb.daily.reduce((sum, day) => sum + day.checklists, 0), 2);
  assert.deepEqual(pbb.today, { started: 2, completed: 1, byStation: [{ station: 'LAX', started: 2, completed: 1 }] });
});

test('presentation figures are only served to the system owner', () => {
  const { employees, pk, pbb } = fixture();
  let route;
  registerPresentationStats({ get: (path, fn) => { route = fn; } }, { employees, passkeys: { db: pk }, pbbDb: pbb, isOwner: user => user.email === 'owner@x.test' });
  const call = loginUser => { const res = { headers: {}, set(k, v) { this.headers[k] = v; return this; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } }; route({ loginUser }, res); return res; };
  assert.equal(call({ email: 'someone@x.test' }).code, 403);
  assert.equal(call(undefined).code, 403);
  const ok = call({ email: 'owner@x.test' });
  assert.equal(ok.code, undefined);
  assert.equal(ok.body.users.registered, 4);
  assert.equal(ok.headers['Cache-Control'], 'private, no-store');
});
