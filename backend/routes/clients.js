// routes/clients.js — CRM clients
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, HttpError } from '../lib/validate.js';

const router = Router();
router.use(authRequired);

const clientSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().max(30).optional().nullable(),
  email: z.string().email().optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  city: z.string().max(120).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

router.get(
  '/',
  requirePerm('client.read', 'lead.read'), // visible to anyone who can see leads/events
  asyncHandler(async (req, res) => {
    const { search } = req.query;
    const params = [req.user.organizationId];
    let where = `organization_id = $1 AND deleted_at IS NULL`;
    if (search) { params.push(`%${String(search).toLowerCase()}%`); where += ` AND (LOWER(name) LIKE $${params.length} OR LOWER(COALESCE(email,'')) LIKE $${params.length} OR COALESCE(phone,'') LIKE $${params.length})`; }
    const r = await query(`SELECT * FROM clients WHERE ${where} ORDER BY name ASC LIMIT 200`, params);
    res.json({ clients: r.rows });
  })
);

router.post(
  '/',
  requirePerm('client.create'),
  validate(clientSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const r = await query(
      `INSERT INTO clients (organization_id, name, phone, email, address, city, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [req.user.organizationId, b.name, b.phone || null, b.email || null, b.address || null, b.city || null, b.notes || null]
    );
    audit(req, { action: 'client.create', entityType: 'client', entityId: r.rows[0].id });
    res.status(201).json({ client: r.rows[0] });
  })
);

router.patch(
  '/:id',
  requirePerm('client.update'),
  validate(clientSchema.partial()),
  asyncHandler(async (req, res) => {
    const fields = [];
    const values = [];
    for (const [k, v] of Object.entries(req.body)) { fields.push(`${k} = $${fields.length + 1}`); values.push(v); }
    if (fields.length === 0) throw new HttpError(400, 'No fields to update');
    values.push(req.params.id, req.user.organizationId);
    const r = await query(
      `UPDATE clients SET ${fields.join(', ')} WHERE id = $${fields.length + 1} AND organization_id = $${fields.length + 2} AND deleted_at IS NULL RETURNING *`,
      values
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Client not found');
    audit(req, { action: 'client.update', entityType: 'client', entityId: req.params.id });
    res.json({ client: r.rows[0] });
  })
);

router.delete(
  '/:id',
  requirePerm('client.delete'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `UPDATE clients SET deleted_at = now() WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL RETURNING id`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Client not found');
    audit(req, { action: 'client.delete', entityType: 'client', entityId: req.params.id });
    res.json({ ok: true });
  })
);

export default router;
