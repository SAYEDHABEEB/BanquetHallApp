// routes/vendors.js — vendor directory
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, HttpError } from '../lib/validate.js';

const router = Router();
router.use(authRequired);

const vendorSchema = z.object({
  name: z.string().min(1).max(120),
  category: z.enum(['catering','decoration','music','photography','flowers','security','transport','other']),
  phone: z.string().max(30).optional().nullable(),
  email: z.string().email().optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  gstin: z.string().max(20).optional().nullable(),
  bank_details: z.object({
    account: z.string().optional(),
    ifsc: z.string().optional(),
    name: z.string().optional(),
    upi: z.string().optional(),
  }).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

router.get(
  '/',
  requirePerm('vendor.read'),
  asyncHandler(async (req, res) => {
    const { category, search } = req.query;
    const params = [req.user.organizationId];
    let where = `organization_id = $1 AND deleted_at IS NULL`;
    if (category) { params.push(category); where += ` AND category = $${params.length}`; }
    if (search)   { params.push(`%${String(search).toLowerCase()}%`); where += ` AND LOWER(name) LIKE $${params.length}`; }
    const r = await query(`SELECT * FROM vendors WHERE ${where} ORDER BY name ASC LIMIT 200`, params);
    res.json({ vendors: r.rows });
  })
);

router.post(
  '/',
  requirePerm('vendor.create'),
  validate(vendorSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const r = await query(
      `INSERT INTO vendors (organization_id, name, category, phone, email, address, gstin, bank_details, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [req.user.organizationId, b.name, b.category, b.phone || null, b.email || null, b.address || null, b.gstin || null, b.bank_details ? JSON.stringify(b.bank_details) : null, b.notes || null]
    );
    audit(req, { action: 'vendor.create', entityType: 'vendor', entityId: r.rows[0].id });
    res.status(201).json({ vendor: r.rows[0] });
  })
);

router.patch(
  '/:id',
  requirePerm('vendor.update'),
  validate(vendorSchema.partial()),
  asyncHandler(async (req, res) => {
    const allowed = ['name','category','phone','email','address','gstin','bank_details','notes'];
    const fields = [];
    const values = [];
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        fields.push(`${k} = $${fields.length + 1}`);
        values.push(k === 'bank_details' ? JSON.stringify(req.body[k]) : req.body[k]);
      }
    }
    if (fields.length === 0) throw new HttpError(400, 'No fields to update');
    values.push(req.params.id, req.user.organizationId);
    const r = await query(
      `UPDATE vendors SET ${fields.join(', ')} WHERE id = $${fields.length + 1} AND organization_id = $${fields.length + 2} AND deleted_at IS NULL RETURNING *`,
      values
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Vendor not found');
    audit(req, { action: 'vendor.update', entityType: 'vendor', entityId: req.params.id });
    res.json({ vendor: r.rows[0] });
  })
);

router.delete(
  '/:id',
  requirePerm('vendor.delete'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `UPDATE vendors SET deleted_at = now() WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL RETURNING id`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Vendor not found');
    audit(req, { action: 'vendor.delete', entityType: 'vendor', entityId: req.params.id });
    res.json({ ok: true });
  })
);

export default router;
