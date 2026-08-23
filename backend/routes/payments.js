// routes/payments.js — record payments received from clients against events
import { Router } from 'express';
import { z } from 'zod';
import { query, withTx } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, HttpError } from '../lib/validate.js';
import { sendNotification } from '../services/whatsapp.js';

const router = Router();
router.use(authRequired);

const paymentSchema = z.object({
  event_id: z.string().uuid(),
  amount: z.coerce.number().positive(),
  method: z.enum(['cash','upi','card','bank_transfer','cheque','other']),
  reference: z.string().max(200).optional().nullable(),
  paid_at: z.string().datetime().optional(),
  notes: z.string().max(2000).optional().nullable(),
});

router.get(
  '/',
  requirePerm('payment.read'),
  asyncHandler(async (req, res) => {
    const { event_id, method, date_from, date_to } = req.query;
    const params = [req.user.organizationId];
    let where = `p.organization_id = $1`;
    if (event_id)  { params.push(event_id);  where += ` AND p.event_id = $${params.length}`; }
    if (method)    { params.push(method);    where += ` AND p.method = $${params.length}`; }
    if (date_from) { params.push(date_from); where += ` AND p.paid_at >= $${params.length}`; }
    if (date_to)   { params.push(date_to);   where += ` AND p.paid_at <= $${params.length}`; }
    const r = await query(
      `SELECT p.*, e.event_number, e.event_type, c.name AS client_name
         FROM payments p
         JOIN events e ON e.id = p.event_id
         LEFT JOIN clients c ON c.id = e.client_id
        WHERE ${where} ORDER BY p.paid_at DESC LIMIT 500`,
      params
    );
    res.json({ payments: r.rows });
  })
);

router.get(
  '/summary',
  requirePerm('payment.read'),
  asyncHandler(async (req, res) => {
    const { date_from, date_to } = req.query;
    const params = [req.user.organizationId];
    let where = `organization_id = $1`;
    if (date_from) { params.push(date_from); where += ` AND paid_at >= $${params.length}`; }
    if (date_to)   { params.push(date_to);   where += ` AND paid_at <= $${params.length}`; }
    const collected = await query(
      `SELECT COALESCE(SUM(amount),0)::float AS total, method, COUNT(*)::int AS count
         FROM payments WHERE ${where} GROUP BY method`,
      params
    );
    const totalCollected = collected.rows.reduce((s, r) => s + Number(r.total), 0);

    const outstanding = await query(
      `SELECT COALESCE(SUM(e.total_amount - COALESCE(p.paid,0)),0)::float AS pending
         FROM events e
         LEFT JOIN (SELECT event_id, SUM(amount) AS paid FROM payments GROUP BY event_id) p ON p.event_id = e.id
        WHERE e.organization_id = $1 AND e.deleted_at IS NULL AND e.status IN ('confirmed','completed')`,
      [req.user.organizationId]
    );
    res.json({
      total_collected: totalCollected,
      by_method: collected.rows,
      pending: Number(outstanding.rows[0].pending || 0),
    });
  })
);

router.post(
  '/',
  requirePerm('payment.create'),
  validate(paymentSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    // Verify event belongs to this org
    const ev = await query(
      `SELECT id, event_number, total_amount, client_id FROM events WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
      [b.event_id, req.user.organizationId]
    );
    if (ev.rowCount === 0) throw new HttpError(400, 'Event not found');

    const payment = await withTx(async (c) => {
      const r = await c.query(
        `INSERT INTO payments (organization_id, event_id, amount, method, reference, paid_at, received_by, notes)
         VALUES ($1,$2,$3,$4,$5,COALESCE($6, now()),$7,$8) RETURNING *`,
        [req.user.organizationId, b.event_id, b.amount, b.method, b.reference || null, b.paid_at || null, req.user.id, b.notes || null]
      );
      return r.rows[0];
    });

    audit(req, { action: 'payment.create', entityType: 'payment', entityId: payment.id, meta: { amount: b.amount, method: b.method } });

    // WhatsApp receipt — best effort
    try {
      const cli = await query(`SELECT name, phone FROM clients WHERE id = $1`, [ev.rows[0].client_id]);
      if (cli.rowCount > 0 && cli.rows[0].phone) {
        await sendNotification({
          organizationId: req.user.organizationId,
          channel: 'whatsapp',
          template: 'payment_received',
          recipient: cli.rows[0].phone,
          vars: { orgName: req.user.orgName, eventNumber: ev.rows[0].event_number, amount: b.amount, method: b.method },
          eventId: ev.rows[0].id,
          paymentId: payment.id,
        });
      }
    } catch (e) { console.warn('[payment.create] whatsapp failed:', e.message); }

    res.status(201).json({ payment });
  })
);

router.delete(
  '/:id',
  requirePerm('payment.delete'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `DELETE FROM payments WHERE id = $1 AND organization_id = $2 RETURNING id`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Payment not found');
    audit(req, { action: 'payment.delete', entityType: 'payment', entityId: req.params.id });
    res.json({ ok: true });
  })
);

export default router;
