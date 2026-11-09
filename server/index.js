import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';
import { authenticate, requireRole } from './auth.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
if (process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Auth emulator is not allowed on this server');
const config = {
  apiKey: process.env.FIREBASE_API_KEY || '',
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.FIREBASE_PROJECT_ID || '',
  appId: process.env.FIREBASE_APP_ID || '',
};
const authReady = Object.values(config).every(Boolean);
const firebaseAuth = config.projectId
  ? getAuth(initializeApp({ projectId: config.projectId })) : null;
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      connectSrc: ["'self'", 'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', 'https://firebaseinstallations.googleapis.com'],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: null,
    },
  },
  strictTransportSecurity: false,
}));
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }));
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.get('/api/ready', async (req, res) => {
  try {
    await pool.query('SELECT firebase_uid FROM app_users LIMIT 0');
    res.status(authReady ? 200 : 503).json({ database: 'ready', authentication: authReady ? 'configured' : 'pending' });
  } catch {
    res.status(503).json({ database: 'unavailable' });
  }
});
app.get('/api/config', (req, res) => res.json({ firebase: authReady ? config : null }));
app.use('/api', (req, res, next) => {
  if (!authReady) return res.status(503).json({ error: '登录服务正在配置中，请稍后再试。' });
  next();
});
app.use('/api', authenticate({
  verifyToken: token => firebaseAuth.verifyIdToken(token),
  findUser: async uid => {
    const result = await pool.query('SELECT role, active FROM app_users WHERE firebase_uid = $1', [uid]);
    return result.rows[0];
  },
}));
app.get('/api/me', (req, res) => res.json({
  uid: req.identity.uid,
  email: req.identity.email,
  role: req.member.role,
}));
app.get('/api/admin/status', requireRole('admin'), async (req, res) => {
  const result = await pool.query('SELECT count(*)::int AS count FROM app_users WHERE active = true');
  res.json({ activeUsers: result.rows[0].count });
});
app.use('/api', (req, res) => res.status(404).json({ error: '接口不存在。' }));
app.use(express.static(fileURLToPath(new URL('../dist', import.meta.url)), { index: 'index.html' }));
app.use((error, req, res, next) => {
  console.error('Request failed', { code: error.code || 'INTERNAL' });
  res.status(500).json({ error: '服务暂时不可用，请稍后重试。' });
});
const server = app.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => {
  console.log(`HAS-STATION listening; authentication ${authReady ? 'configured' : 'pending'}`);
});
async function shutdown() {
  server.close(async () => { await pool.end(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
