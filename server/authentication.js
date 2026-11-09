// Primary identity validation includes revoked tokens, password provider and account status.
export function createAuthenticator(verifyIdentity) {
  return async req => {
    const user = await verifyIdentity(req);
    if (!user.emailVerified) {
      throw Object.assign(new Error('Verify your email address before signing in.'), {
        status: 403, code: 'EMAIL_VERIFICATION_REQUIRED',
      });
    }
    return user;
  };
}

export function createPasskeyAuthenticator(primaryAuthenticate, store, tokenReader) {
  return async req => {
    const user = await primaryAuthenticate(req), token = tokenReader(req);
    if (!store.validSession(user, token)) {
      throw Object.assign(new Error('Verify your passkey to continue.'), { status: 401, code: 'PASSKEY_REQUIRED' });
    }
    if (req.res && !req.passkeyExpiryTimer) {
      req.passkeyExpiryTimer = setTimeout(() => req.res.end(), Math.max(1, store.expiresAt(user, token) - Date.now()));
      req.passkeyExpiryTimer.unref();
      const recheck = setInterval(async () => {
        try {
          await primaryAuthenticate(req);
          if (!store.validSession(user, token)) req.res.end();
        } catch { req.res.end(); }
      }, 15000);
      recheck.unref();
      req.res.once('close', () => { clearTimeout(req.passkeyExpiryTimer); clearInterval(recheck); });
    }
    return user;
  };
}
