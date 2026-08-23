// routes/users.js — user management (owner only)
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, HttpError } from '../lib/validate.js';
import { hashPassword } from '../lib/auth.js';

const router = Router();
router.use(authRequired);

const updateSchema = z.object({
  full_name: z.string().min(1).max(120).optional(),
  phone: z.string().max(30).nullable().optional(),
  role: z.enum(['owner','manager','accountant','staff']).optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(8).optional(),
});

router.get(
  '/',
  requirePerm('user.read'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `SELECT id, email, full_name, phone, role, is_active, last_login_at, created_at
         FROM users WHERE organization_id = $1 AND deleted_at IS NULL
        ORDER BY created_at ASC`,
      [req.user.organizationId]
    );
    res.json({ users: r.rows });
  })
);

router.patch(
  '/:id',
  requirePerm('user.update'),
  validate(updateSchema),
  asyncHandler(async (req, res) => {
    const fields = [];
    const values = [];
    const b = req.body;
    if (b.full_name !== undefined) { fields.push(`full_name = $${fields.length + 1}`); values.push(b.full_name); }
    if (b.phone !== undefined)     { fields.push(`phone = $${fields.length + 1}`);      values.push(b.phone); }
    if (b.role !== undefined)      { fields.push(`role = $${fields.length + 1}`);       values.push(b.role); }
    if (b.is_active !== undefined) { fields.push(`is_active = $${fields.length + 1}`);  values.push(b.is_active); }
    if (b.password !== undefined)  { fields.push(`password_hash = $${fields.length + 1}`); values.push(await hashPassword(b.password)); }
    if (fields.length === 0) throw new HttpError(400, 'No fields to update');
    values.push(req.params.id, req.user.organizationId);
    const r = await query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = $${fields.length + 1} AND organization_id = $${fields.length + 2} AND deleted_at IS NULL RETURNING id, email, full_name, phone, role, is_active`,
      values
    );
    if (r.rowCount === 0) throw new HttpError(404, 'User not found');
    audit(req, { action: 'user.update', entityType: 'user', entityId: req.params.id, meta: { fields: Object.keys(b) } });
    res.json({ user: r.rows[0] });
  })
);

router.delete(
  '/:id',
  requirePerm('user.delete'),
  asyncHandler(async (req, res) => {
    if (req.params.id === req.user.id) throw new HttpError(400, 'Cannot delete yourself');
    const r = await query(
      `UPDATE users SET deleted_at = now() WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL RETURNING id`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'User not found');
    audit(req, { action: 'user.delete', entityType: 'user', entityId: req.params.id });
    res.json({ ok: true });
  })
);

export default router;
