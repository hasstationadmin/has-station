export function authenticate({ verifyToken, findUser }) {
  return async (req, res, next) => {
    const match = /^Bearer ([^\s]+)$/.exec(req.get('authorization') || '');
    if (!match) return res.status(401).json({ error: '请先登录。' });
    let identity;
    try {
      identity = await verifyToken(match[1]);
    } catch {
      return res.status(401).json({ error: '登录已过期，请重新登录。' });
    }
    if (!identity.email_verified) {
      return res.status(403).json({ error: '请先验证邮箱，再重新登录。' });
    }
    try {
      const user = await findUser(identity.uid);
      if (!user?.active) {
        return res.status(403).json({ error: '账号尚未获得访问权限，请联系管理员。' });
      }
      req.identity = identity;
      req.member = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireRole(role) {
  return (req, res, next) => {
    if (req.member?.role !== role) {
      return res.status(403).json({ error: '没有访问此功能的权限。' });
    }
    next();
  };
}
