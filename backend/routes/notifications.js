// routes/notifications.js — list, view, and manually send notifications
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, HttpError } from '../lib/validate.js';
import { sendNotification } from '../services/whatsapp.js';
import { config } from '../lib/config.js';

const router = Router();
router.use(authRequired);

router.get(
  '/',
  requirePerm('notification.read'),
  asyncHandler(async (req, res) => {
    const { channel, status, lead_id, event_id, payment_id } = req.query;
    const params = [req.user.organizationId];
    let where = `n.organization_id = $1`;
    if (channel)   { params.push(channel);   where += ` AND n.channel = $${params.length}`; }
    if (status)    { params.push(status);    where += ` AND n.status = $${params.length}`; }
    if (lead_id)   { params.push(lead_id);   where += ` AND n.lead_id = $${params.length}`; }
    if (event_id)  { params.push(event_id);  where += ` AND n.event_id = $${params.length}`; }
    if (payment_id){ params.push(payment_id);where += ` AND n.payment_id = $${params.length}`; }
    const r = await query(
      `SELECT n.* FROM notifications n WHERE ${where} ORDER BY n.created_at DESC LIMIT 200`,
      params
    );
    res.json({
      notifications: r.rows,
      driver: { whatsapp: config.WHATSAPP_DRIVER, brand: config.WHATSAPP_BRAND, from: config.WHATSAPP_FROM },
    });
  })
);

router.get(
  '/:id',
  requirePerm('notification.read'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `SELECT * FROM notifications WHERE id = $1 AND organization_id = $2`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Notification not found');
    res.json({ notification: r.rows[0] });
  })
);

const sendSchema = z.object({
  channel: z.enum(['whatsapp','sms','email']).default('whatsapp'),
  template: z.string().min(1),
  recipient: z.string().min(3),
  vars: z.record(z.any()).default({}),
  event_id: z.string().uuid().optional().nullable(),
  lead_id: z.string().uuid().optional().nullable(),
  payment_id: z.string().uuid().optional().nullable(),
});

router.post(
  '/send',
  requirePerm('notification.create'),
  validate(sendSchema),
  asyncHandler(async (req, res) => {
    const n = await sendNotification({
      organizationId: req.user.organizationId,
      channel: req.body.channel,
      template: req.body.template,
      recipient: req.body.recipient,
      vars: { ...req.body.vars, orgName: req.user.orgName },
      eventId: req.body.event_id || null,
      leadId: req.body.lead_id || null,
      paymentId: req.body.payment_id || null,
    });
    audit(req, { action: 'notification.send', entityType: 'notification', entityId: n.id, meta: { template: n.template } });
    res.status(201).json({ notification: n });
  })
);

export default router;
