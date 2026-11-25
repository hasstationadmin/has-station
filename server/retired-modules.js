// Retired modules stay inaccessible through legacy, prefixed and encoded URLs.
export function isRetiredModulePath(pathname) {
  try { pathname = decodeURIComponent(pathname); } catch { return false; }
  pathname = pathname.replace(/\/+/g, '/');
  return /^\/(?:has\/)?(?:finance(?:-api|-demo-api|-report-center)?|attendance(?:-request|-api)?|schedule|staff-schedule-api)(?:\/|\.html(?:\/|$)|$)/i.test(pathname);
}
export function retiredModuleRoutes(req, res, next) {
  if (!isRetiredModulePath(req.path)) return next();
  res.set('Cache-Control', 'no-store');
  return res.status(404).json({ error: 'Page not found.' });
}
