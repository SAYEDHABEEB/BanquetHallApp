// routes/leads.js — CRM lead pipeline
import { Router } from 'express';
import { z } from 'zod';
import { query, withTx } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, HttpError } from '../lib/validate.js';
import { sendNotification } from '../services/whatsapp.js';

const router = Router();
router.use(authRequired);

const leadSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().max(30).optional().nullable(),
  email: z.string().email().optional().nullable(),
  source: z.string().max(60).optional().nullable(),
  event_type: z.string().max(60).optional().nullable(),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  guest_count: z.coerce.number().int().positive().optional().nullable(),
  budget_inr: z.coerce.number().nonnegative().optional().nullable(),
  hall_id: z.string().uuid().optional().nullable(),
  status: z.enum(['new','contacted','qualified','quoted','won','lost']).default('new'),
  assigned_to: z.string().uuid().optional().nullable(),
  notes: z.string().max(5000).optional().nullable(),
  follow_up_at: z.string().datetime().optional().nullable(),
});

router.get(
  '/',
  requirePerm('lead.read'),
  asyncHandler(async (req, res) => {
    const { status, search, follow_up_due } = req.query;
    const params = [req.user.organizationId];
    let where = `l.organization_id = $1 AND l.deleted_at IS NULL`;
    if (status) { params.push(status); where += ` AND l.status = $${params.length}`; }
    if (search) { params.push(`%${String(search).toLowerCase()}%`); where += ` AND (LOWER(l.name) LIKE $${params.length} OR COALESCE(l.phone,'') LIKE $${params.length})`; }
    if (follow_up_due === 'true') { where += ` AND l.follow_up_at IS NOT NULL AND l.follow_up_at <= now() AND l.status NOT IN ('won','lost')`; }
    const r = await query(
      `SELECT l.*, h.name AS hall_name, u.full_name AS assigned_to_name
         FROM leads l
         LEFT JOIN halls h ON h.id = l.hall_id
         LEFT JOIN users u ON u.id = l.assigned_to
        WHERE ${where}
        ORDER BY l.created_at DESC LIMIT 200`,
      params
    );
    // Pipeline summary
    const summary = await query(
      `SELECT status, COUNT(*)::int AS count FROM leads
        WHERE organization_id = $1 AND deleted_at IS NULL GROUP BY status`,
      [req.user.organizationId]
    );
    const summaryObj = Object.fromEntries(summary.rows.map((x) => [x.status, x.count]));
    res.json({ leads: r.rows, summary: summaryObj });
  })
);

router.get(
  '/:id',
  requirePerm('lead.read'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `SELECT l.*, h.name AS hall_name, u.full_name AS assigned_to_name
         FROM leads l
         LEFT JOIN halls h ON h.id = l.hall_id
         LEFT JOIN users u ON u.id = l.assigned_to
        WHERE l.id = $1 AND l.organization_id = $2 AND l.deleted_at IS NULL`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Lead not found');
    res.json({ lead: r.rows[0] });
  })
);

router.post(
  '/',
  requirePerm('lead.create'),
  validate(leadSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const r = await query(
      `INSERT INTO leads (organization_id, name, phone, email, source, event_type, event_date, guest_count, budget_inr, hall_id, status, assigned_to, notes, follow_up_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [req.user.organizationId, b.name, b.phone || null, b.email || null, b.source || null, b.event_type || null, b.event_date || null, b.guest_count || null, b.budget_inr || null, b.hall_id || null, b.status, b.assigned_to || null, b.notes || null, b.follow_up_at || null]
    );
    audit(req, { action: 'lead.create', entityType: 'lead', entityId: r.rows[0].id });
    res.status(201).json({ lead: r.rows[0] });
  })
);

router.patch(
  '/:id',
  requirePerm('lead.update'),
  validate(leadSchema.partial()),
  asyncHandler(async (req, res) => {
    const fields = [];
    const values = [];
    for (const [k, v] of Object.entries(req.body)) {
      if (k === 'status' && v === 'contacted') { fields.push(`last_contacted_at = now()`); }
      fields.push(`${k} = $${fields.length + 1}`);
      values.push(v);
    }
    if (fields.length === 0) throw new HttpError(400, 'No fields to update');
    values.push(req.params.id, req.user.organizationId);
    const r = await query(
      `UPDATE leads SET ${fields.join(', ')} WHERE id = $${fields.length + 1} AND organization_id = $${fields.length + 2} AND deleted_at IS NULL RETURNING *`,
      values
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Lead not found');
    audit(req, { action: 'lead.update', entityType: 'lead', entityId: req.params.id, meta: req.body });
    res.json({ lead: r.rows[0] });
  })
);

router.post(
  '/:id/follow-up',
  requirePerm('lead.update'),
  validate(z.object({ follow_up_at: z.string().datetime() })),
  asyncHandler(async (req, res) => {
    const r = await query(
      `UPDATE leads SET follow_up_at = $1 WHERE id = $2 AND organization_id = $3 AND deleted_at IS NULL RETURNING *`,
      [req.body.follow_up_at, req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Lead not found');
    audit(req, { action: 'lead.followup.scheduled', entityType: 'lead', entityId: req.params.id });
    res.json({ lead: r.rows[0] });
  })
);

router.delete(
  '/:id',
  requirePerm('lead.delete'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `UPDATE leads SET deleted_at = now() WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL RETURNING id`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Lead not found');
    audit(req, { action: 'lead.delete', entityType: 'lead', entityId: req.params.id });
    res.json({ ok: true });
  })
);

export default router;
