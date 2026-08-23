// middleware/audit.js — append-only audit log helper
import { query } from '../db/pool.js';

/**
 * Record an audit log entry. Always async, never throws.
 * Call inside request handlers or after a successful mutation.
 */
export async function audit(req, { action, entityType, entityId, meta = {} } = {}) {
  try {
    if (!req.user) return; // only log authenticated activity
    await query(
      `INSERT INTO audit_logs (organization_id, user_id, action, entity_type, entity_id, meta, ip, user_agent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        req.user.organizationId,
        req.user.id,
        action,
        entityType || null,
        entityId == null ? null : String(entityId),
        JSON.stringify(meta),
        req.ip || null,
        req.headers['user-agent'] || null,
      ]
    );
  } catch (e) {
    console.warn('[audit] failed:', e.message);
  }
}
