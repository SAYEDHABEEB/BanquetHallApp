// routes/audit.js — read audit log (owner / accountant only)
import { Router } from 'express';
import { query } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../lib/validate.js';

const router = Router();
router.use(authRequired);

router.get(
  '/',
  requirePerm('audit.read'),
  asyncHandler(async (req, res) => {
    const { user_id, action, entity_type, limit } = req.query;
    const params = [req.user.organizationId];
    let where = `a.organization_id = $1`;
    if (user_id)     { params.push(user_id);     where += ` AND user_id = $${params.length}`; }
    if (action)      { params.push(action);      where += ` AND action = $${params.length}`; }
    if (entity_type) { params.push(entity_type); where += ` AND entity_type = $${params.length}`; }
    const lim = Math.min(parseInt(limit, 10) || 200, 1000);
    params.push(lim);
    const r = await query(
      `SELECT a.id, a.organization_id, a.user_id, a.action, a.entity_type, a.entity_id, a.meta,
              a.ip, a.user_agent, a.created_at,
              u.email AS user_email, u.full_name AS user_name
         FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
        WHERE ${where} ORDER BY a.created_at DESC LIMIT $${params.length}`,
      params
    );
    res.json({ logs: r.rows });
  })
);

export default router;
