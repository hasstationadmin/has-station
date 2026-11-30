import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

const cookieName = '__Host-has_passkey';
const flowName = '__Host-has_passkey_flow';
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'strict', path: '/' };
const cookie = (req, name) => {
  const token = String(req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(name+'='))?.slice(name.length+1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : '';
};
export const passkeyToken = req => cookie(req, cookieName);
export function passkeyRoutes({ primaryAuthenticate, store, origin, issueLoginToken, sendEmailCode }) {
  const router = Router();
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.get('Sec-Fetch-Site') === 'cross-site' || (req.method !== 'GET' && req.get('Origin') !== origin)) return res.status(403).json({ error: 'Cross-site request rejected.' });
    next();
  });
  // Shared airport networks can put many employees behind the same public IP.
  router.use(rateLimit({ windowMs: 60000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false }));
  router.use((req, res, next) => {
    req.passkeyFlow = cookie(req, flowName) || crypto.randomBytes(32).toString('base64url');
    res.cookie(flowName, req.passkeyFlow, { ...cookieOptions, maxAge: 15*60000 });
    next();
  });
  if (issueLoginToken) {
    const loginLimit = rateLimit({ windowMs: 60000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false });
    router.post('/login/options', loginLimit, async (req, res) => {
      try { res.json(await store.loginOptions(req.passkeyFlow)); }
      catch { res.status(400).json({ error: 'Unable to start passkey sign-in.' }); }
    });
    router.post('/login/verify', loginLimit, async (req, res) => {
      let result;
      try {
        result = await store.login(req.passkeyFlow, req.body || {});
        const customToken = await issueLoginToken(result.uid, crypto.createHash('sha256').update(result.token).digest('hex'));
        res.cookie(cookieName, result.token, { ...cookieOptions, maxAge: 8*3600000 });
        res.json({ customToken });
      } catch (error) {
        if (result?.token) store.logout(result.token);
        res.status(error.status || 401).json({ error: error.status === 429 || error.code === 'PASSKEY_NOT_REGISTERED' ? error.message : 'Passkey sign-in failed. Try again or sign in with your password.', code: error.code || 'SIGN_IN_REQUIRED' });
      }
    });
  }
  router.use(async (req, res, next) => {
    try {
      req.loginUser = await primaryAuthenticate(req);
      next();
    } catch (error) { res.status(error.status || 401).json({ error: error.status === 403 ? error.message : 'Please sign in again.', code: error.code || 'SIGN_IN_REQUIRED' }); }
  });
  const handle = fn => async (req, res) => {
    let result;
    try {
      result = await fn(req);
      // Passwordless Firebase identities are cryptographically bound to this exact local cookie.
      if (result?.token && req.loginUser.provider === 'passkey' && issueLoginToken) result.customToken = await issueLoginToken(req.loginUser.uid, crypto.createHash('sha256').update(result.token).digest('hex'));
      if (result?.token) res.cookie(cookieName, result.token, { ...cookieOptions, maxAge: 8*3600000 });
      const { token, ...body } = result || { ok: true }; res.json(body);
    }
    catch (error) { if (result?.token) store.logout(result.token); res.status(error.status || 500).json({ error: error.status ? error.message : 'Authentication temporarily unavailable.', code: error.code || 'PASSKEY_ERROR' }); }
  };
  router.get('/status', handle(req => store.status(req.loginUser, passkeyToken(req))));
  // Only explicit foreground interaction calls this endpoint. Other requests never renew idle time.
  router.post('/activity', handle(req => store.activity(req.loginUser, passkeyToken(req))));
  router.post('/device/register/options', handle(req => store.registrationOptions(req.loginUser, req.passkeyFlow, passkeyToken(req), true)));
  router.post('/device/register/verify', handle(req => store.register(req.loginUser, req.passkeyFlow, passkeyToken(req), req.body || {}, true)));
  router.post('/register/options', handle(req => store.registrationOptions(req.loginUser, req.passkeyFlow, passkeyToken(req))));
  router.post('/register/verify', handle(req => store.register(req.loginUser, req.passkeyFlow, passkeyToken(req), req.body || {})));
  router.post('/authenticate/options', handle(req => store.authenticationOptions(req.loginUser, req.passkeyFlow)));
  router.post('/authenticate/verify', handle(req => store.authenticate(req.loginUser, req.passkeyFlow, req.body || {})));
  router.post(['/totp/enroll','/totp/confirm','/totp/verify','/totp/reset'], (_req,res) => res.status(410).json({ error: 'Authenticator has been retired. Sign in with a passkey or complete first-time passkey setup.', code: 'AUTHENTICATOR_RETIRED' }));
  router.post(['/recovery','/recovery/rotate','/recovery/confirm'], (_req,res) => res.status(410).json({ error: 'Recovery codes are no longer supported. Contact your administrator for an identity check and security reset.', code: 'RECOVERY_CODES_RETIRED' }));
  if (sendEmailCode) {
    // Backup sign-in when a passkey cannot be used on this computer. Never returns the code itself.
    router.post('/email-code/send', handle(async req => {
      const { code, expires } = store.emailCodeStart(req.loginUser, req.passkeyFlow);
      try { await sendEmailCode(req.loginUser.email, code); }
      catch {
        store.emailCodeCancel(req.loginUser);
        throw Object.assign(new Error('Unable to send the code right now. Try again in a minute, or use your passkey.'), { status: 503, code: 'EMAIL_CODE_SEND_FAILED' });
      }
      return { sent: true, expires };
    }));
    router.post('/email-code/verify', handle(req => store.emailCodeVerify(req.loginUser, req.passkeyFlow, req.body?.code)));
  }
  router.get('/credentials', handle(req => store.list(req.loginUser, passkeyToken(req))));
  router.post('/credentials/remove', handle(req => { store.remove(req.loginUser, passkeyToken(req), req.body?.id); return { ok: true }; }));
  router.post('/logout', (req, res) => { store.logout(passkeyToken(req)); res.clearCookie(cookieName, cookieOptions); res.clearCookie(flowName, cookieOptions); res.json({ ok: true }); });
  return router;
}
