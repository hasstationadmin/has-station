import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hotp } from '../server/totp.js';
test('retired OTP utility remains deterministic for historical compatibility only', () => {
 assert.equal(hotp(Buffer.from('12345678901234567890'),0),'755224');
 assert.doesNotMatch(fs.readFileSync('src/portal-login.js','utf8'),/Microsoft Authenticator|authenticator-panel|choose-authenticator|\/totp\//);
 assert.doesNotMatch(fs.readFileSync('server/passkey-store.js','utf8'),/async beginTotp|verifyTotp\(|confirmTotp\(|importLegacyAuthenticators/);
});
