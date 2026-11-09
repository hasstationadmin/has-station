import { pool } from './db.js';

try {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_users (
      firebase_uid varchar(128) PRIMARY KEY,
      role text NOT NULL CHECK (role IN ('admin', 'staff')),
      active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  console.log('Database schema ready');
} finally {
  await pool.end();
}
