import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Database from 'better-sqlite3';
import { createRequire } from 'node:module';
const { registerPush } = createRequire(import.meta.url)('../migration-runtime/has/server/approvalPush.js');

test('the iPhone app registers its Apple token, and the prefix cannot be sent from outside', async t => {
  const db = new Database(':memory:'), app = express();
  const service = registerPush(app, { employees: { db }, profiles: { linked: () => ({ id: 'e1' }) }, authenticate: async () => ({ uid: 'u1' }), env: { HAS_APNS_KEY_DIR: '/nonexistent' } });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => { service.close(); server.close(); db.close(); });
  const deviceId = '11111111-2222-4333-8444-555555555555', token = 'AB'.repeat(32);
  const post = async body => (await fetch('http://127.0.0.1:' + server.address().port + '/notification-api/device', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceId, platform: 'ios-app', ...body }) })).status;
  assert.equal(await post({ token: 'apns:' + token }), 400);
  assert.equal(await post({ apnsToken: '../' + token }), 400);
  assert.equal(await post({ apnsToken: token }), 200);
  assert.deepEqual(db.prepare('SELECT uid,token,platform,enabled FROM notification_tokens').all(), [{ uid: 'u1', token: 'apns:' + token.toLowerCase(), platform: 'ios-app', enabled: 1 }]);
  assert.equal(await post({ enabled: false }), 200);
  assert.equal(db.prepare('SELECT enabled FROM notification_tokens').get().enabled, 0);
  assert.equal(await post({ token: 'fcm-browser-token-that-is-long-enough' }), 200);
  assert.equal(db.prepare('SELECT token FROM notification_tokens').get().token, 'fcm-browser-token-that-is-long-enough');
});
