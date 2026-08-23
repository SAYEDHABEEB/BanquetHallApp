// routes/halls.js — CRUD for halls (venues)
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, pagination, HttpError } from '../lib/validate.js';

const router = Router();
router.use(authRequired);

const hallSchema = z.object({
  name: z.string().min(1).max(120),
  capacity: z.coerce.number().int().positive().max(100000),
  hourly_rate: z.coerce.number().nonnegative().max(10_000_000),
  description: z.string().max(2000).optional().nullable(),
  amenities: z.array(z.string()).default([]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#3b82f6'),
  is_active: z.boolean().default(true),
});

router.get(
  '/',
  requirePerm('hall.read'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `SELECT id, name, capacity, hourly_rate, description, amenities, color, is_active, created_at
         FROM halls WHERE organization_id = $1 AND deleted_at IS NULL
        ORDER BY name ASC`,
      [req.user.organizationId]
    );
    res.json({ halls: r.rows });
  })
);

router.get(
  '/:id',
  requirePerm('hall.read'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `SELECT * FROM halls WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Hall not found');
    res.json({ hall: r.rows[0] });
  })
);

router.post(
  '/',
  requirePerm('hall.create'),
  validate(hallSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const r = await query(
      `INSERT INTO halls (organization_id, name, capacity, hourly_rate, description, amenities, color, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [req.user.organizationId, b.name, b.capacity, b.hourly_rate, b.description || null, JSON.stringify(b.amenities), b.color, b.is_active]
    );
    audit(req, { action: 'hall.create', entityType: 'hall', entityId: r.rows[0].id, meta: { name: b.name } });
    res.status(201).json({ hall: r.rows[0] });
  })
);

router.patch(
  '/:id',
  requirePerm('hall.update'),
  validate(hallSchema.partial()),
  asyncHandler(async (req, res) => {
    const fields = [];
    const values = [];
    for (const [k, v] of Object.entries(req.body)) {
      if (k === 'amenities') { fields.push(`${k} = $${fields.length + 1}`); values.push(JSON.stringify(v)); }
      else { fields.push(`${k} = $${fields.length + 1}`); values.push(v); }
    }
    if (fields.length === 0) throw new HttpError(400, 'No fields to update');
    values.push(req.params.id, req.user.organizationId);
    const r = await query(
      `UPDATE halls SET ${fields.join(', ')} WHERE id = $${fields.length + 1} AND organization_id = $${fields.length + 2} AND deleted_at IS NULL RETURNING *`,
      values
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Hall not found');
    audit(req, { action: 'hall.update', entityType: 'hall', entityId: req.params.id });
    res.json({ hall: r.rows[0] });
  })
);

router.delete(
  '/:id',
  requirePerm('hall.delete'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `UPDATE halls SET deleted_at = now() WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL RETURNING id`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Hall not found');
    audit(req, { action: 'hall.delete', entityType: 'hall', entityId: req.params.id });
    res.json({ ok: true });
  })
);

export default router;
