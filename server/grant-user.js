import { pool } from './db.js';

const [uid, role = 'staff'] = process.argv.slice(2);
if (!uid || uid.length > 128 || !['admin', 'staff'].includes(role)) {
  console.error('Usage: npm run user:grant -- FIREBASE_UID [admin|staff]');
  process.exitCode = 1;
} else {
  try {
    await pool.query(`
      INSERT INTO app_users (firebase_uid, role) VALUES ($1, $2)
      ON CONFLICT (firebase_uid) DO UPDATE
      SET role = EXCLUDED.role, active = true, updated_at = now()
    `, [uid, role]);
    console.log(`Account access granted: ${role}`);
  } finally {
    await pool.end();
  }
}
