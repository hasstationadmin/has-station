import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRecoveryStore } from '../server/account-recovery.js';
import { purgeExpiredRecoveryRequests, RECOVERY_RETENTION_DAYS } from '../server/recovery-retention.js';
const require = createRequire(import.meta.url), Database = require('better-sqlite3');
const DAY = 24 * 60 * 60 * 1000, now = Date.parse('2026-12-07T00:00:00Z');
const ago = days => new Date(now - days * DAY).toISOString();

function setup(t) {
  const db = new Database(':memory:'); t.after(() => db.close());
  const store = createRecoveryStore({ db, isAdmin: () => true });
  const add = (id, record) => store.put({ id, reference: id, status: 'approved', updatedAt: ago(RECOVERY_RETENTION_DAYS + 1), ...record });
  const ids = () => db.prepare('SELECT id FROM account_recovery_requests ORDER BY id').all().map(row => row.id);
  return { db, store, add, ids };
}

test('deletes closed recovery requests and their mail rows after the retention period', t => {
  const { db, store, add, ids } = setup(t);
  add('old-approved', {});
  add('old-rejected', { status: 'rejected' });
  store.queue({ id: 'old-approved' }, 'decision');
  db.prepare("UPDATE account_recovery_mail SET status='sent'").run();
  assert.equal(purgeExpiredRecoveryRequests(db, { now }), 2);
  assert.deepEqual(ids(), []);
  assert.equal(db.prepare('SELECT count(*) n FROM account_recovery_mail').get().n, 0);
});

test('keeps recent, pending and in-flight requests', t => {
  const { db, store, add, ids } = setup(t);
  add('recent', { updatedAt: ago(RECOVERY_RETENTION_DAYS - 1) });
  add('pending', { status: 'pending' });
  add('email-change', { emailChange: { state: 'awaiting-verification' } });
  add('passkey-reset', { passkeyReset: { state: 'awaiting-confirmation' } });
  add('rebuild-queued', { rebuild: { state: 'queued' } });
  add('rebuild-done', { rebuild: { state: 'completed' } });
  add('mail-pending', {});
  store.queue({ id: 'mail-pending' }, 'decision');
  assert.equal(purgeExpiredRecoveryRequests(db, { now }), 1);
  assert.deepEqual(ids(), ['email-change', 'mail-pending', 'passkey-reset', 'pending', 'rebuild-queued', 'recent']);
});
