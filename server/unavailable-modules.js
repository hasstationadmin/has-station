// Run before API registration and static file serving, including legacy /has aliases.
export function rejectStaffSchedule(req, res, next) {
  if (/^\/(?:has\/)?(?:staff-schedule-api(?:[./-]|$)|schedule(?:[./-]|$))/i.test(req.path)) {
    return res.set('Cache-Control', 'no-store').status(404).json({ error: 'Staff Schedule is not available on HAS Station.' });
  }
  next();
}
