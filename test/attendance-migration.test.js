import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import express from 'express';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
const require = createRequire(import.meta.url);
const attendance = require('../migration-runtime/attendanceRequests.js');

test('attendance requests remain local and cannot be submitted as another employee', async () => {
  const db = new Database(':memory:');
  const employee = { id: 'signed-in-employee', name: 'Test Employee' };
  let sends = 0;
  const app = express(); app.use(express.json());
  const storage = attendance.createSqliteStorage({ db });
  const service = attendance.registerAttendance(app, {
    db, storage,
    employees: { get: () => ({ employees: [employee] }) },
    profiles: { linked: () => employee },
    authenticate: async () => ({ uid: 'test-uid' }),
    client: { channels: { fetch: async () => { sends++; throw new Error('External notifications must stay disabled'); } } },
  });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  try {
    const options = {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: crypto.randomUUID(), employeeId: 'someone-else', type: 'late', date: '2026-11-08', arrivalTime: '15:30', reason: 'Synthetic verification', note: '' }),
    };
    const url = `http://127.0.0.1:${server.address().port}/attendance-api/requests`;
    const rejected = await fetch(url, options);
    assert.equal(rejected.status, 403);
    assert.equal(db.prepare('SELECT count(*) AS n FROM attendance_requests').get().n, 0);
    options.body = JSON.stringify({ ...JSON.parse(options.body), employeeId: employee.id });
    const response = await fetch(url, options);
    const result = await response.json();
    assert.equal(response.status, 201);
    assert.equal(result.record.employeeId, employee.id);
    assert.equal(result.notificationDisabled, true);
    assert.equal(sends, 0);
    assert.equal(db.prepare('SELECT count(*) AS n FROM attendance_requests').get().n, 1);
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='staff_schedule_days'").get().n, 0);
  } finally {
    service.close(); await new Promise(resolve => server.close(resolve)); db.close();
  }
});
