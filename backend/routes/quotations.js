// routes/quotations.js — Quotation builder with line items, totals, status workflow
import { Router } from 'express';
import { z } from 'zod';
import { query, withTx } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, HttpError } from '../lib/validate.js';
import { nextSequence, todayPeriod } from '../lib/sequence.js';
import { sendNotification } from '../services/whatsapp.js';

const router = Router();
router.use(authRequired);

const itemSchema = z.object({
  description: z.string().min(1).max(500),
  qty: z.coerce.number().positive(),
  unit_price: z.coerce.number().nonnegative(),
  tax_rate: z.coerce.number().min(0).max(1).default(0),
  sort_order: z.coerce.number().int().default(0),
});

const quotationSchema = z.object({
  lead_id: z.string().uuid().optional().nullable(),
  client_id: z.string().uuid().optional().nullable(),
  hall_id: z.string().uuid().optional().nullable(),
  event_type: z.string().max(60).optional().nullable(),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  guest_count: z.coerce.number().int().positive().optional().nullable(),
  valid_until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  status: z.enum(['draft','sent','accepted','rejected','expired']).default('draft'),
  notes: z.string().max(5000).optional().nullable(),
  terms: z.string().max(5000).optional().nullable(),
  items: z.array(itemSchema).default([]),
});

function recompute(quoteId) {
  // sync totals based on items
  return query(
    `UPDATE quotations q SET
        subtotal = COALESCE((SELECT SUM(qty * unit_price) FROM quotation_items WHERE quotation_id = q.id), 0),
        tax_total = COALESCE((SELECT SUM(qty * unit_price * tax_rate) FROM quotation_items WHERE quotation_id = q.id), 0)
     WHERE q.id = $1
     RETURNING *`,
    [quoteId]
  );
}

router.get(
  '/',
  requirePerm('quotation.read'),
  asyncHandler(async (req, res) => {
    const { status, lead_id, client_id } = req.query;
    const params = [req.user.organizationId];
    let where = `q.organization_id = $1 AND q.deleted_at IS NULL`;
    if (status) { params.push(status); where += ` AND q.status = $${params.length}`; }
    if (lead_id) { params.push(lead_id); where += ` AND q.lead_id = $${params.length}`; }
    if (client_id) { params.push(client_id); where += ` AND q.client_id = $${params.length}`; }
    const r = await query(
      `SELECT q.*, l.name AS lead_name, c.name AS client_name
         FROM quotations q
         LEFT JOIN leads l ON l.id = q.lead_id
         LEFT JOIN clients c ON c.id = q.client_id
        WHERE ${where} ORDER BY q.created_at DESC LIMIT 200`,
      params
    );
    res.json({ quotations: r.rows });
  })
);

router.get(
  '/:id',
  requirePerm('quotation.read'),
  asyncHandler(async (req, res) => {
    const q = await query(
      `SELECT q.*, l.name AS lead_name, c.name AS client_name, h.name AS hall_name
         FROM quotations q
         LEFT JOIN leads l ON l.id = q.lead_id
         LEFT JOIN clients c ON c.id = q.client_id
         LEFT JOIN halls h ON h.id = q.hall_id
        WHERE q.id = $1 AND q.organization_id = $2 AND q.deleted_at IS NULL`,
      [req.params.id, req.user.organizationId]
    );
    if (q.rowCount === 0) throw new HttpError(404, 'Quotation not found');
    const items = await query(`SELECT * FROM quotation_items WHERE quotation_id = $1 ORDER BY sort_order, id`, [req.params.id]);
    res.json({ quotation: q.rows[0], items: items.rows });
  })
);

router.post(
  '/',
  requirePerm('quotation.create'),
  validate(quotationSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const seq = await nextSequence({ orgId: req.user.organizationId, prefix: 'QT', period: todayPeriod() });
    const quoteNumber = `QT-${todayPeriod()}-${seq}`;

    const result = await withTx(async (c) => {
      const q = await c.query(
        `INSERT INTO quotations (organization_id, lead_id, client_id, hall_id, quote_number, event_type, event_date, guest_count, valid_until, status, notes, terms, created_by, subtotal, tax_total, grand_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,0,0,0) RETURNING *`,
        [req.user.organizationId, b.lead_id || null, b.client_id || null, b.hall_id || null, quoteNumber, b.event_type || null, b.event_date || null, b.guest_count || null, b.valid_until || null, b.status, b.notes || null, b.terms || null, req.user.id]
      );
      const quote = q.rows[0];
      for (const it of b.items) {
        const lineTotal = Number(it.qty) * Number(it.unit_price) * (1 + Number(it.tax_rate || 0));
        await c.query(
          `INSERT INTO quotation_items (quotation_id, description, qty, unit_price, tax_rate, line_total, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [quote.id, it.description, it.qty, it.unit_price, it.tax_rate, lineTotal, it.sort_order || 0]
        );
      }
      const upd = await c.query(
        `UPDATE quotations q SET
            subtotal = COALESCE((SELECT SUM(qty * unit_price) FROM quotation_items WHERE quotation_id = q.id), 0),
            tax_total = COALESCE((SELECT SUM(qty * unit_price * tax_rate) FROM quotation_items WHERE quotation_id = q.id), 0),
            grand_total = COALESCE((SELECT SUM(qty * unit_price * (1 + tax_rate)) FROM quotation_items WHERE quotation_id = q.id), 0)
         WHERE q.id = $1 RETURNING *`,
        [quote.id]
      );
      return upd.rows[0];
    });

    audit(req, { action: 'quotation.create', entityType: 'quotation', entityId: result.id, meta: { grand_total: result.grand_total } });
    res.status(201).json({ quotation: result });
  })
);

router.patch(
  '/:id',
  requirePerm('quotation.update'),
  validate(quotationSchema.partial()),
  asyncHandler(async (req, res) => {
    const allowed = ['lead_id','client_id','hall_id','event_type','event_date','guest_count','valid_until','status','notes','terms'];
    const fields = [];
    const values = [];
    for (const k of allowed) if (req.body[k] !== undefined) { fields.push(`${k} = $${fields.length + 1}`); values.push(req.body[k]); }
    if (fields.length === 0) throw new HttpError(400, 'No fields to update');
    if (req.body.status === 'accepted') fields.push(`accepted_at = now()`);
    values.push(req.params.id, req.user.organizationId);
    const r = await query(
      `UPDATE quotations SET ${fields.join(', ')} WHERE id = $${fields.length + 1} AND organization_id = $${fields.length + 2} AND deleted_at IS NULL RETURNING *`,
      values
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Quotation not found');
    audit(req, { action: 'quotation.update', entityType: 'quotation', entityId: req.params.id, meta: req.body });
    res.json({ quotation: r.rows[0] });
  })
);

router.post(
  '/:id/items',
  requirePerm('quotation.update'),
  validate(itemSchema),
  asyncHandler(async (req, res) => {
    const it = req.body;
    const lineTotal = Number(it.qty) * Number(it.unit_price) * (1 + Number(it.tax_rate || 0));
    const r = await query(
      `INSERT INTO quotation_items (quotation_id, description, qty, unit_price, tax_rate, line_total, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [req.params.id, it.description, it.qty, it.unit_price, it.tax_rate, lineTotal, it.sort_order || 0]
    );
    await recompute(req.params.id);
    audit(req, { action: 'quotation.item.add', entityType: 'quotation', entityId: req.params.id });
    res.status(201).json({ item: r.rows[0] });
  })
);

router.delete(
  '/:id/items/:itemId',
  requirePerm('quotation.update'),
  asyncHandler(async (req, res) => {
    const r = await query(`DELETE FROM quotation_items WHERE id = $1 AND quotation_id = $2`, [req.params.itemId, req.params.id]);
    if (r.rowCount === 0) throw new HttpError(404, 'Item not found');
    await recompute(req.params.id);
    res.json({ ok: true });
  })
);

router.post(
  '/:id/send',
  requirePerm('quotation.update'),
  asyncHandler(async (req, res) => {
    // Mark as sent and trigger WhatsApp (if recipient phone available)
    const q = await query(
      `SELECT q.*, l.phone AS lead_phone, l.name AS lead_name
         FROM quotations q LEFT JOIN leads l ON l.id = q.lead_id
        WHERE q.id = $1 AND q.organization_id = $2 AND q.deleted_at IS NULL`,
      [req.params.id, req.user.organizationId]
    );
    if (q.rowCount === 0) throw new HttpError(404, 'Quotation not found');
    const quote = q.rows[0];
    await query(`UPDATE quotations SET status = 'sent' WHERE id = $1`, [quote.id]);

    if (quote.lead_phone) {
      try {
        await sendNotification({
          organizationId: req.user.organizationId,
          channel: 'whatsapp',
          template: 'quotation_sent',
          recipient: quote.lead_phone,
          vars: { orgName: req.user.orgName, quoteNumber: quote.quote_number, totalAmount: quote.grand_total, validUntil: quote.valid_until || '—' },
          leadId: quote.lead_id,
        });
      } catch (e) { console.warn('[quotation.send] whatsapp failed:', e.message); }
    }
    audit(req, { action: 'quotation.send', entityType: 'quotation', entityId: quote.id });
    res.json({ ok: true });
  })
);

router.delete(
  '/:id',
  requirePerm('quotation.delete'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `UPDATE quotations SET deleted_at = now() WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL RETURNING id`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Quotation not found');
    audit(req, { action: 'quotation.delete', entityType: 'quotation', entityId: req.params.id });
    res.json({ ok: true });
  })
);

export default router;
