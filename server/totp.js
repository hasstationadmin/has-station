import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function encodeBase32(bytes) {
  let bits = 0, value = 0, output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { output += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits) output += ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function decodeBase32(text) {
  const clean = String(text || '').replace(/[\s=]/g, '').toUpperCase();
  if (!clean || [...clean].some(char => !ALPHABET.includes(char))) throw new Error('Invalid authenticator key.');
  let bits = 0, value = 0;
  const bytes = [];
  for (const char of clean) {
    value = (value << 5) | ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(bytes);
}

export function generateSecret() {
  return encodeBase32(crypto.randomBytes(20));
}

export function hotp(key, counter) {
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', key).update(counterBytes).digest();
  const offset = digest[digest.length - 1] & 15;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, '0');
}

function sameCode(left, right) {
  const a = Buffer.from(left), b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Microsoft Authenticator uses 6-digit SHA-1 TOTP with a 30-second step.
export function classifyCode(secret, code, now) {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return { kind: 'format' };
  let key;
  try { key = decodeBase32(secret); } catch { return { kind: 'format' }; }
  const current = Math.floor(now / 1000 / 30);
  for (let offset = -8; offset <= 2; offset += 1) {
    const step = current + offset;
    if (step < 0) continue;
    if (!sameCode(hotp(key, step), normalized)) continue;
    return Math.abs(offset) <= 1 ? { kind: 'match', step } : { kind: 'expired', step };
  }
  return { kind: 'wrong' };
}

export function matchingStep(secret, code, now, window = 1) {
  const result = classifyCode(secret, code, now);
  if (result.kind !== 'match') return null;
  const current = Math.floor(now / 1000 / 30);
  return Math.abs(result.step - current) <= window ? result.step : null;
}

export function keyUri({ secret, account, issuer = 'HAS-STATION' }) {
  const label = encodeURIComponent(`${issuer}:${account || 'account'}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
