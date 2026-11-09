import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

export const cookieName = '__Host-has_mfa';
export const sessionToken = req => {
  const value = String(req.headers.cookie || '').split(';').map(item => item.trim()).find(item => item.startsWith(cookieName + '='));
  const token = value?.slice(cookieName.length + 1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : '';
};
export function mfaRoutes({ verifyIdentity, store, origin }) {
  const router = Router();
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'GET' && (req.get('Origin') && req.get('Origin') !== origin || req.get('Sec-Fetch-Site') === 'cross-site')) {
      return res.status(403).json({ error: 'Cross-site request rejected.' });
    }
    next();
  });
  router.use(rateLimit({ windowMs: 60000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }));
  router.use(async (req, res, next) => {
    try { req.loginUser = await verifyIdentity(req); next(); }
    catch { res.status(401).json({ error: 'Please sign in again.', code: 'REAUTH_REQUIRED' }); }
  });
  const handler = fn => async (req, res) => {
    try { await fn(req, res); }
    catch (error) { res.status(error.status || 500).json({ error: error.status ? error.message : 'Authentication is temporarily unavailable.', code: error.code || 'MFA_ERROR' }); }
  };
  router.get('/status', handler((req, res) => res.json(store.status(req.loginUser, sessionToken(req)))));
  router.post('/enroll', handler((req, res) => res.json(store.begin(req.loginUser))));
  for (const [route, enrolling] of [['/enroll/confirm', true], ['/verify', false]]) {
    router.post(route, handler((req, res) => {
      const result = store.complete(req.loginUser, req.body?.code, enrolling);
      res.cookie(cookieName, result.token, { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 8 * 3600000 });
      res.json({ verified: true, recoveryCodes: result.recoveryCodes, usedRecovery: result.usedRecovery });
    }));
  }
  router.post('/logout', handler((req, res) => {
    store.logout(sessionToken(req));
    res.clearCookie(cookieName, { httpOnly: true, secure: true, sameSite: 'strict', path: '/' });
    res.json({ ok: true });
  }));
  return router;
}
