// routes/expenses.js — vendor / catering / decoration costs per event (or general)
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, HttpError } from '../lib/validate.js';

const router = Router();
router.use(authRequired);

const expenseSchema = z.object({
  event_id: z.string().uuid().optional().nullable(),
  vendor_id: z.string().uuid().optional().nullable(),
  category: z.enum(['catering','decoration','staff','utility','rent','transport','music','photography','flowers','security','other']),
  description: z.string().min(1).max(500),
  amount: z.coerce.number().nonnegative(),
  tax_included: z.boolean().default(false),
  incurred_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  payment_method: z.enum(['cash','upi','card','bank_transfer','cheque','other']).optional().nullable(),
  reference: z.string().max(200).optional().nullable(),
  receipt_file_id: z.string().uuid().optional().nullable(),
});

router.get(
  '/',
  requirePerm('expense.read'),
  asyncHandler(async (req, res) => {
    const { event_id, vendor_id, category, date_from, date_to } = req.query;
    const params = [req.user.organizationId];
    let where = `e.organization_id = $1 AND e.deleted_at IS NULL`;
    if (event_id) { params.push(event_id); where += ` AND e.event_id = $${params.length}`; }
    if (vendor_id) { params.push(vendor_id); where += ` AND e.vendor_id = $${params.length}`; }
    if (category) { params.push(category); where += ` AND e.category = $${params.length}`; }
    if (date_from) { params.push(date_from); where += ` AND e.incurred_on >= $${params.length}`; }
    if (date_to)   { params.push(date_to);   where += ` AND e.incurred_on <= $${params.length}`; }
    const r = await query(
      `SELECT e.*, v.name AS vendor_name, ev.event_number, ev.event_type
         FROM expenses e
         LEFT JOIN vendors v ON v.id = e.vendor_id
         LEFT JOIN events ev ON ev.id = e.event_id
        WHERE ${where} ORDER BY e.incurred_on DESC, e.created_at DESC LIMIT 500`,
      params
    );
    res.json({ expenses: r.rows });
  })
);

router.get(
  '/:id',
  requirePerm('expense.read'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `SELECT e.*, v.name AS vendor_name FROM expenses e
         LEFT JOIN vendors v ON v.id = e.vendor_id
        WHERE e.id = $1 AND e.organization_id = $2 AND e.deleted_at IS NULL`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Expense not found');
    res.json({ expense: r.rows[0] });
  })
);

router.post(
  '/',
  requirePerm('expense.create'),
  validate(expenseSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const r = await query(
      `INSERT INTO expenses (organization_id, event_id, vendor_id, category, description, amount, tax_included,
                             incurred_on, paid_on, payment_method, reference, receipt_file_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [req.user.organizationId, b.event_id || null, b.vendor_id || null, b.category, b.description, b.amount, b.tax_included,
       b.incurred_on, b.paid_on || null, b.payment_method || null, b.reference || null, b.receipt_file_id || null, req.user.id]
    );
    audit(req, { action: 'expense.create', entityType: 'expense', entityId: r.rows[0].id, meta: { amount: b.amount, category: b.category } });
    res.status(201).json({ expense: r.rows[0] });
  })
);

router.patch(
  '/:id',
  requirePerm('expense.update'),
  validate(expenseSchema.partial()),
  asyncHandler(async (req, res) => {
    const allowed = ['event_id','vendor_id','category','description','amount','tax_included','incurred_on','paid_on','payment_method','reference','receipt_file_id'];
    const fields = [];
    const values = [];
    for (const k of allowed) if (req.body[k] !== undefined) { fields.push(`${k} = $${fields.length + 1}`); values.push(req.body[k]); }
    if (fields.length === 0) throw new HttpError(400, 'No fields to update');
    values.push(req.params.id, req.user.organizationId);
    const r = await query(
      `UPDATE expenses SET ${fields.join(', ')} WHERE id = $${fields.length + 1} AND organization_id = $${fields.length + 2} AND deleted_at IS NULL RETURNING *`,
      values
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Expense not found');
    audit(req, { action: 'expense.update', entityType: 'expense', entityId: req.params.id });
    res.json({ expense: r.rows[0] });
  })
);

router.delete(
  '/:id',
  requirePerm('expense.delete'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `UPDATE expenses SET deleted_at = now() WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL RETURNING id`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Expense not found');
    audit(req, { action: 'expense.delete', entityType: 'expense', entityId: req.params.id });
    res.json({ ok: true });
  })
);

export default router;
