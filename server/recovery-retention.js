// Retention for Account Recovery Requests (see docs/data-retention-schedule.md).
// A closed request is deleted, with its mail queue rows, once it has not changed for
// RECOVERY_RETENTION_DAYS. Requests still pending, or with an operation in flight, are kept.
export const RECOVERY_RETENTION_DAYS = 180;
const DAY = 24 * 60 * 60 * 1000;

function inFlight(record) {
  if (record.status === 'pending') return true;
  if (record.emailChange?.state === 'awaiting-verification') return true;
  if (record.passkeyReset?.state === 'awaiting-confirmation') return true;
  if (record.rebuild && !['completed', 'failed'].includes(record.rebuild.state)) return true;
  return false;
}

export function purgeExpiredRecoveryRequests(db, { now = Date.now(), retentionDays = RECOVERY_RETENTION_DAYS } = {}) {
  const cutoff = now - retentionDays * DAY;
  const rows = db.prepare('SELECT id,data FROM account_recovery_requests').all();
  const mailBusy = db.prepare("SELECT 1 FROM account_recovery_mail WHERE request_id=? AND status IN ('pending','sending') LIMIT 1");
  const removeMail = db.prepare('DELETE FROM account_recovery_mail WHERE request_id=?');
  const removeRequest = db.prepare('DELETE FROM account_recovery_requests WHERE id=?');
  let removed = 0;
  db.transaction(() => {
    for (const row of rows) {
      let record;
      try { record = JSON.parse(row.data); } catch { continue; }
      const updated = Date.parse(record.updatedAt || record.submittedAt);
      if (!Number.isFinite(updated) || updated > cutoff || inFlight(record) || mailBusy.get(row.id)) continue;
      removeMail.run(row.id);
      removeRequest.run(row.id);
      removed++;
    }
  })();
  return removed;
}

export function createRecoveryRetention({ db, intervalMs = DAY, log = console }) {
  const run = () => {
    try {
      const removed = purgeExpiredRecoveryRequests(db);
      if (removed) log.info?.(`Recovery retention: deleted ${removed} closed request(s) older than ${RECOVERY_RETENTION_DAYS} days.`);
    } catch (error) {
      log.error?.('Recovery retention failed:', String(error.message).slice(0, 200));
    }
  };
  const first = setTimeout(run, 60000); first.unref?.();
  const timer = intervalMs > 0 ? setInterval(run, intervalMs) : null; timer?.unref?.();
  return { run, close() { clearTimeout(first); if (timer) clearInterval(timer); } };
}
