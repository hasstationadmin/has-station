import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http2 from 'node:http2';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createApnsTransport } = require('../migration-runtime/has/server/apnsTransport.js');
const { isMobileDevice } = require('../migration-runtime/has/server/pushDevice.js');
const DEVICE = 'ab'.repeat(32);

async function apple(status, body) {
  const seen = [], server = http2.createServer();
  server.on('stream', (stream, headers) => { let text = ''; stream.on('data', part => { text += part; }); stream.on('end', () => { seen.push({ headers, body: JSON.parse(text) }); stream.respond({ ':status': status }); stream.end(body); }); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { seen, host: 'http://127.0.0.1:' + server.address().port, close: () => server.close() };
}
function keyFolder() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'apns-')), pair = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  fs.writeFileSync(path.join(folder, 'AuthKey_ABCDE12345.p8'), pair.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  return { folder, publicKey: pair.publicKey };
}

test('sends a signed alert to the iPhone app', async () => {
  const server = await apple(200, ''), key = keyFolder(), push = createApnsTransport({ env: { HAS_APNS_KEY_DIR: key.folder }, host: server.host });
  assert.equal(push.configured(), true);
  await push.send('apns:' + DEVICE, { title: 'New Approval Request', body: 'Demo', url: '/has-form', requestId: 'r1', source: 'has_form' });
  const { headers, body } = server.seen[0], [head, claims, signature] = headers.authorization.replace('bearer ', '').split('.');
  assert.equal(headers[':path'], '/3/device/' + DEVICE);
  assert.equal(headers['apns-topic'], 'com.has-station.app');
  assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'ES256', kid: 'ABCDE12345' });
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).iss, '5WY9HNTV8L');
  assert.equal(crypto.verify('sha256', Buffer.from(head + '.' + claims), { key: key.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')), true);
  assert.deepEqual(body, { aps: { alert: { title: 'New Approval Request', body: 'Demo' }, sound: 'default' }, url: '/has-form', source: 'has_form', requestId: 'r1' });
  server.close();
});

test('a phone without the app is reported as gone, other refusals are not', async () => {
  const key = keyFolder();
  for (const [status, reason, expected] of [[410, 'Unregistered', 410], [400, 'BadDeviceToken', 410], [403, 'InvalidProviderToken', 403]]) {
    const server = await apple(status, JSON.stringify({ reason }));
    await assert.rejects(createApnsTransport({ env: { HAS_APNS_KEY_DIR: key.folder }, host: server.host }).send('apns:' + DEVICE, {}), error => error.statusCode === expected && error.message === reason);
    server.close();
  }
});

test('stays off without a key and never sends to a malformed token', async () => {
  const empty = createApnsTransport({ env: { HAS_APNS_KEY_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'apns-')) } });
  assert.equal(empty.configured(), false);
  await assert.rejects(empty.send('apns:' + DEVICE, {}), /not configured/);
  await assert.rejects(empty.send('apns:../../other', {}), /Invalid notification device/);
  assert.equal(isMobileDevice({ platform: 'ios-app', user_agent: 'HasStation/1 CFNetwork Darwin' }), true);
});
