// Operator-only tool: use after documented employee identity verification.
import path from 'node:path';
import fs from 'node:fs';
import { createPasskeyStore } from '../server/passkey-store.js';
const [uid, actor, reason, confirmation] = process.argv.slice(2);
if (!uid || !actor || !reason || confirmation !== '--identity-verified') throw Error('Usage: node scripts/authorize-passkey-enrollment.js UID OPERATOR "Identity verification method and ticket reference" --identity-verified');
const filename = path.join(process.env.HAS_DATA_DIR || '/var/lib/has-station', 'passkeys.db');
if (!fs.existsSync(filename)) throw Error('Passkey database not found. Check HAS_DATA_DIR.');
const store = createPasskeyStore({ filename, origin: process.env.PUBLIC_ORIGIN || 'https://has-station.com' });
try { store.authorizeEnrollment(uid, actor, reason); console.log('Identity verification recorded; first enrollment authorized for 24 hours. Existing authenticators were not changed.'); }
finally { store.close(); }
