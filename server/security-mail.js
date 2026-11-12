import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { getClient } = require('../migration-runtime/has/server/hasPbbGmail.js');

export function createSecurityMailer({ store, firebase, now = Date.now, send, resolveRecipient, intervalMs = 30000 }) {
  const db = store.db;
  let running = false, closed = false;
  async function deliver(message) {
    if (send) return send(message);
    const { gmail, userId, sender } = getClient();
    const raw = [`From: HAS-Station Security <${sender}>`, `To: ${message.to}`, 'Subject: HAS-Station account security notification', `Message-ID: <has-security-${message.id}@has-station.com>`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', Buffer.from(message.text).toString('base64')].join('\r\n');
    const response = await gmail.users.messages.send({ userId, requestBody: { raw: Buffer.from(require('../migration-runtime/has/server/emailTemplate').brandMime(raw)).toString('base64url') } }, { timeout: 30000, retry: false });
    if (!response.data.id) throw Error('No delivery acknowledgement');
    return response.data.id;
  }
  async function flush() {
    if (running || closed) return;
    running = true;
    try {
      const rows = db.prepare("SELECT * FROM passkey_security_mail WHERE status<>'sent' AND next_attempt<=? ORDER BY id LIMIT 10").all(now());
      for (const row of rows) {
        try {
          const account = resolveRecipient ? await resolveRecipient(row.uid) : await firebase.getUser(row.uid);
          if (closed) return;
          const to = account.email;
          if (!account.emailVerified || !/^[^\s<>@\r\n]+@[^\s<>@\r\n]+\.[^\s<>@\r\n]+$/.test(to || '')) throw Error('Verified notification email unavailable');
          const text = `A security change was recorded for your HAS-Station account.\nEvent: ${row.event}\nTime (UTC): ${new Date(row.at).toISOString()}\nReference: SEC-${row.id}\n\nIf this was not you, contact your company administrator immediately. Open https://has-station.com directly to review Passkeys & recovery.\nNever send anyone your recovery codes or passkey.\nThis message contains no login or recovery code.`;
          const id = await deliver({ id: row.id, to, text });
          if (closed) return;
          if (!id) throw Error('No delivery acknowledgement');
          db.prepare("UPDATE passkey_security_mail SET status='sent',attempts=attempts+1,message_id=?,error=NULL WHERE id=?").run(String(id), row.id);
        } catch {
          if (closed) return;
          db.prepare("UPDATE passkey_security_mail SET status='retry',attempts=attempts+1,next_attempt=?,error=? WHERE id=?").run(now()+Math.min(3600000,30000*2**Math.min(row.attempts,7)), 'Delivery failed or verified recipient unavailable; inspect mail configuration and account contact.', row.id);
        }
      }
    } finally { running = false; }
  }
  const timer = intervalMs > 0 ? setInterval(() => void flush(), intervalMs) : null;
  timer?.unref();
  return { flush, close() { closed = true; if (timer) clearInterval(timer); } };
}
