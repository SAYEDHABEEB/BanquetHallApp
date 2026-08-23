// lib/sequence.js — atomic per-tenant sequence generator (e.g. INV-202606-0001)
import { withTx } from '../db/pool.js';

/**
 * Get the next sequence number for a given (prefix, period).
 * Uses an internal counter table with a unique index so two parallel
 * requests can't grab the same number.
 */
export async function nextSequence({ orgId, prefix, period }) {
  return withTx(async (c) => {
    await c.query(`
      CREATE TABLE IF NOT EXISTS _sequence_counters (
        organization_id UUID NOT NULL,
        prefix          TEXT NOT NULL,
        period          TEXT NOT NULL,
        counter         INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (organization_id, prefix, period)
      )
    `);
    const r = await c.query(
      `INSERT INTO _sequence_counters (organization_id, prefix, period, counter)
       VALUES ($1, $2, $3, 1)
       ON CONFLICT (organization_id, prefix, period)
         DO UPDATE SET counter = _sequence_counters.counter + 1
       RETURNING counter`,
      [orgId, prefix, period]
    );
    return String(r.rows[0].counter).padStart(4, '0');
  });
}

export function todayPeriod() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
}
