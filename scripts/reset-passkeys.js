// Run only after an administrator independently verifies the employee's identity.
import path from 'node:path';
import fs from 'node:fs';
import { createPasskeyStore } from '../server/passkey-store.js';

const [uid, actor, reason, confirmation] = process.argv.slice(2);
if (!uid || !actor || !reason || confirmation !== '--identity-verified') {
  console.error('Usage: node scripts/reset-passkeys.js FIREBASE_UID OPERATOR "Identity verification reason (10+ characters)" --identity-verified');
  process.exit(1);
}
const filename = path.join(process.env.HAS_DATA_DIR || '/var/lib/has-station', 'passkeys.db');
if (!fs.existsSync(filename)) throw new Error('Passkey database not found; verify HAS_DATA_DIR before resetting.');
const store = createPasskeyStore({ filename, origin: process.env.PUBLIC_ORIGIN || 'https://has-station.com' });
try {
  if (!store.db.prepare('SELECT 1 FROM passkey_credentials WHERE uid=? UNION ALL SELECT 1 FROM passkey_totp WHERE uid=? UNION ALL SELECT 1 FROM passkey_accounts WHERE uid=?').get(uid, uid, uid)) throw new Error('No security records for this UID. Verify the employee UID before resetting.');
  store.reset(uid, actor, reason);
  console.log('Passkeys, recovery codes and sessions revoked. The employee must sign in with email/password and register a new passkey.');
} finally { store.close(); }
