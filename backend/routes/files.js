// routes/files.js — upload + list + download files (booking agreements, ID proofs, receipts, contracts)
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, HttpError } from '../lib/validate.js';
import { upload, recordFile, readFile } from '../services/uploads.js';

const router = Router();
router.use(authRequired);

const ALLOWED_CATEGORIES = ['booking_agreement','id_proof','payment_receipt','event_contract','quotation','invoice','other'];

router.post(
  '/upload',
  requirePerm('file.create'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'No file provided (field name: file)');
    const category = ALLOWED_CATEGORIES.includes(req.body.category) ? req.body.category : 'other';
    const file = await recordFile(req, req.file, {
      category,
      eventId: req.body.event_id,
      leadId: req.body.lead_id,
      clientId: req.body.client_id,
      quotationId: req.body.quotation_id,
      expenseId: req.body.expense_id,
      paymentId: req.body.payment_id,
    });
    audit(req, { action: 'file.upload', entityType: 'file', entityId: file.id, meta: { category, name: file.original_name } });
    res.status(201).json({ file });
  })
);

router.get(
  '/',
  requirePerm('file.read'),
  asyncHandler(async (req, res) => {
    const { category, event_id, lead_id, client_id, quotation_id, expense_id, payment_id } = req.query;
    const params = [req.user.organizationId];
    let where = `organization_id = $1`;
    if (category)    { params.push(category);    where += ` AND category = $${params.length}`; }
    if (event_id)    { params.push(event_id);    where += ` AND event_id = $${params.length}`; }
    if (lead_id)     { params.push(lead_id);     where += ` AND lead_id = $${params.length}`; }
    if (client_id)   { params.push(client_id);   where += ` AND client_id = $${params.length}`; }
    if (quotation_id){ params.push(quotation_id);where += ` AND quotation_id = $${params.length}`; }
    if (expense_id)  { params.push(expense_id);  where += ` AND expense_id = $${params.length}`; }
    if (payment_id)  { params.push(payment_id);  where += ` AND payment_id = $${params.length}`; }
    const r = await query(`SELECT * FROM files WHERE ${where} ORDER BY created_at DESC LIMIT 200`, params);
    res.json({ files: r.rows });
  })
);

router.get(
  '/:id/download',
  requirePerm('file.read'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `SELECT * FROM files WHERE id = $1 AND organization_id = $2`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'File not found');
    const file = r.rows[0];
    res.setHeader('Content-Type', file.mime_type);
    res.setHeader('Content-Disposition', `attachment; filename="${file.original_name}"`);
    const stream = await readFile(file);
    stream.pipe(res);
  })
);

router.delete(
  '/:id',
  requirePerm('file.delete'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `DELETE FROM files WHERE id = $1 AND organization_id = $2 RETURNING id`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'File not found');
    audit(req, { action: 'file.delete', entityType: 'file', entityId: req.params.id });
    res.json({ ok: true });
  })
);

export default router;
