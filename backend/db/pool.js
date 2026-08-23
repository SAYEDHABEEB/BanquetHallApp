// db/pool.js — PostgreSQL connection pool + helper for transactions
import pg from 'pg';
import { config } from '../lib/config.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  ssl: config.DATABASE_SSL ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (err) => {
  console.error('[pg pool] unexpected error on idle client', err);
});

/** Run a parameterised query. Always use $1, $2, ... placeholders. */
export async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const ms = Date.now() - start;
  if (ms > 200) console.warn(`[pg] slow query ${ms}ms: ${text.slice(0, 80)}`);
  return res;
}

/** Run a function inside a transaction. Commits on success, rolls back on throw. */
export async function withTx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Health check — verifies a SELECT 1 roundtrip succeeds. */
export async function ping() {
  const r = await pool.query('SELECT 1 AS x');
  return r.rows[0].x === 1;
}

/** Graceful shutdown. */
export async function closePool() {
  await pool.end();
}
