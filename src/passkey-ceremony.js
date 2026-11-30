// Release the page even when a browser/password manager never settles WebAuthn.
export async function runPasskeyCeremony(start, { abort, onCancel, timeoutMs = 60000 }) {
  let timer, settled = false, rejectWait;
  const stop = code => {
    if (settled) return;
    settled = true;
    rejectWait(Object.assign(new Error(code), { code }));
    try { abort(); } catch {}
  };
  const stopped = new Promise((_, reject) => { rejectWait = reject; });
  try {
    onCancel(() => stop('PASSKEY_WAIT_CANCELLED'));
    timer = setTimeout(() => stop('PASSKEY_WAIT_TIMEOUT'), timeoutMs);
    return await Promise.race([start(), stopped]);
  } finally {
    settled = true;
    clearTimeout(timer);
    onCancel(null);
  }
}
