// Keep Finance review access separate from ordinary report editing permissions.
export function registerFinanceAccess(app, { authenticate, isOwner }) {
  app.use(async (req, res, next) => {
    if (!/^\/finance-api(?:\/|$)/.test(req.path)) return next();
    res.set('Cache-Control', 'private, no-store');
    try {
      const user = await authenticate(req);
      if (!isOwner(user)) return res.status(403).json({ error: 'Finance is currently available to the administrator only.' });
      if (req.method !== 'GET') return res.status(405).json({ error: 'Read-only endpoint.' });
      if (req.path === '/finance-api/access') return res.json({ canAccess: true });
      const routes = { '/finance-api/accounts': '/profile-api/workspace', '/finance-api/context': '/has-report-api/context' };
      const report = /^\/finance-api\/reports\/(da|wwh|rechargeable)\/(20\d{2}-(?:0[1-9]|1[0-2]))$/.exec(req.path);
      const target = routes[req.path] || (report && '/has-report-api/' + report[1] + '/' + report[2]);
      if (!target) return res.status(404).json({ error: 'Not found.' });
      req.url = target + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
      next();
    } catch (error) {
      res.status(error.status || 401).json({ error: error.status === 403 ? error.message : 'Please sign in to continue.' });
    }
  });
}
