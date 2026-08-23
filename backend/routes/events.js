// routes/events.js — Event bookings (confirmed reservations) with conflict detection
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

const eventSchema = z.object({
  hall_id: z.string().uuid(),
  client_id: z.string().uuid().optional().nullable(),
  lead_id: z.string().uuid().optional().nullable(),
  quotation_id: z.string().uuid().optional().nullable(),
  event_type: z.string().min(1).max(60),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start_time: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/),
  end_time: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/),
  guest_count: z.coerce.number().int().positive(),
  status: z.enum(['inquiry','confirmed','cancelled','completed']).default('confirmed'),
  total_amount: z.coerce.number().nonnegative().default(0),
  notes: z.string().max(5000).optional().nullable(),
});

async function checkHallCapacityAndConflict(client, { id, hallId, eventDate, startTime, endTime, guestCount, excludeId = null }) {
  const hall = await client.query(
    `SELECT id, capacity, name FROM halls WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
    [hallId, id]
  );
  if (hall.rowCount === 0) throw new HttpError(400, 'Hall not found');
  if (guestCount > hall.rows[0].capacity) {
    throw new HttpError(409, `guest_count (${guestCount}) exceeds hall capacity (${hall.rows[0].capacity})`);
  }
  // Time overlap check: existing.start < new.end AND existing.end > new.start
  const conflictParams = [hallId, eventDate, endTime, startTime, id];
  let whereExtra = '';
  if (excludeId) { whereExtra = ` AND id != $${conflictParams.length + 1}`; conflictParams.push(excludeId); }
  const conflict = await client.query(
    `SELECT id, event_number, start_time, end_time FROM events
      WHERE hall_id = $1 AND event_date = $2 AND deleted_at IS NULL
        AND status IN ('confirmed','inquiry')
        AND start_time < $3 AND end_time > $4
        AND organization_id = $5 ${whereExtra}
      LIMIT 1`,
    conflictParams
  );
  if (conflict.rowCount > 0) {
    const c = conflict.rows[0];
    throw new HttpError(409, `Hall is already booked from ${c.start_time} to ${c.end_time} (event ${c.event_number})`);
  }
}

router.get(
  '/',
  requirePerm('event.read'),
  asyncHandler(async (req, res) => {
    const { date_from, date_to, hall_id, status, client_id } = req.query;
    const params = [req.user.organizationId];
    let where = `e.organization_id = $1 AND e.deleted_at IS NULL`;
    if (date_from) { params.push(date_from); where += ` AND e.event_date >= $${params.length}`; }
    if (date_to)   { params.push(date_to);   where += ` AND e.event_date <= $${params.length}`; }
    if (hall_id)   { params.push(hall_id);   where += ` AND e.hall_id = $${params.length}`; }
    if (status)    { params.push(status);    where += ` AND e.status = $${params.length}`; }
    if (client_id) { params.push(client_id); where += ` AND e.client_id = $${params.length}`; }
    const r = await query(
      `SELECT e.*, h.name AS hall_name, h.color AS hall_color, c.name AS client_name, c.phone AS client_phone
         FROM events e
         LEFT JOIN halls h ON h.id = e.hall_id
         LEFT JOIN clients c ON c.id = e.client_id
        WHERE ${where} ORDER BY e.event_date ASC, e.start_time ASC LIMIT 500`,
      params
    );
    res.json({ events: r.rows });
  })
);

router.get(
  '/:id',
  requirePerm('event.read'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `SELECT e.*, h.name AS hall_name, h.color AS hall_color, h.capacity AS hall_capacity, h.hourly_rate AS hall_rate,
              c.name AS client_name, c.phone AS client_phone, c.email AS client_email
         FROM events e
         LEFT JOIN halls h ON h.id = e.hall_id
         LEFT JOIN clients c ON c.id = e.client_id
        WHERE e.id = $1 AND e.organization_id = $2 AND e.deleted_at IS NULL`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Event not found');
    const event = r.rows[0];
    const payments = await query(
      `SELECT id, amount, method, reference, paid_at FROM payments
        WHERE event_id = $1 ORDER BY paid_at DESC`,
      [event.id]
    );
    const expenses = await query(
      `SELECT id, category, description, amount, incurred_on, vendor_id FROM expenses
        WHERE event_id = $1 AND deleted_at IS NULL ORDER BY incurred_on DESC`,
      [event.id]
    );
    const staff = await query(
      `SELECT es.*, u.full_name, u.email FROM event_staff es
         JOIN users u ON u.id = es.user_id
        WHERE es.event_id = $1`,
      [event.id]
    );
    res.json({ event, payments: payments.rows, expenses: expenses.rows, staff: staff.rows });
  })
);

router.post(
  '/',
  requirePerm('event.create'),
  validate(eventSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const seq = await nextSequence({ orgId: req.user.organizationId, prefix: 'EVT', period: todayPeriod() });
    const eventNumber = `EVT-${todayPeriod()}-${seq}`;

    const created = await withTx(async (c) => {
      await checkHallCapacityAndConflict(c, {
        id: req.user.organizationId,
        hallId: b.hall_id,
        eventDate: b.event_date,
        startTime: b.start_time,
        endTime: b.end_time,
        guestCount: b.guest_count,
      });
      const r = await c.query(
        `INSERT INTO events (organization_id, hall_id, client_id, lead_id, quotation_id, event_number, event_type,
                             event_date, start_time, end_time, guest_count, status, total_amount, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
        [req.user.organizationId, b.hall_id, b.client_id || null, b.lead_id || null, b.quotation_id || null,
         eventNumber, b.event_type, b.event_date, b.start_time, b.end_time, b.guest_count, b.status, b.total_amount, b.notes || null]
      );
      // If this event came from a lead, mark the lead as won.
      if (b.lead_id) {
        await c.query(
          `UPDATE leads SET status = 'won', won_event_id = $1 WHERE id = $2 AND organization_id = $3 AND deleted_at IS NULL`,
          [r.rows[0].id, b.lead_id, req.user.organizationId]
        );
      }
      return r.rows[0];
    });

    audit(req, { action: 'event.create', entityType: 'event', entityId: created.id, meta: { event_number: eventNumber } });

    // WhatsApp confirmation (best-effort)
    try {
      const c = await query(`SELECT phone, name FROM clients WHERE id = $1`, [created.client_id]);
      if (c.rowCount > 0 && c.rows[0].phone) {
        await sendNotification({
          organizationId: req.user.organizationId,
          channel: 'whatsapp',
          template: 'booking_confirmation',
          recipient: c.rows[0].phone,
          vars: { orgName: req.user.orgName, customerName: c.rows[0].name, eventNumber, eventType: created.event_type, eventDate: created.event_date, hallName: '', totalAmount: created.total_amount },
          eventId: created.id,
        });
      }
    } catch (e) { console.warn('[event.create] whatsapp failed:', e.message); }

    res.status(201).json({ event: created });
  })
);

router.patch(
  '/:id',
  requirePerm('event.update'),
  validate(eventSchema.partial()),
  asyncHandler(async (req, res) => {
    const b = req.body;
    // If date/time/hall/guests change, re-check capacity + conflict
    if (b.hall_id || b.event_date || b.start_time || b.end_time || b.guest_count) {
      const cur = await query(
        `SELECT hall_id, event_date, start_time, end_time, guest_count FROM events
          WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`,
        [req.params.id, req.user.organizationId]
      );
      if (cur.rowCount === 0) throw new HttpError(404, 'Event not found');
      const merged = {
        hallId: b.hall_id || cur.rows[0].hall_id,
        eventDate: b.event_date || cur.rows[0].event_date,
        startTime: b.start_time || cur.rows[0].start_time,
        endTime: b.end_time || cur.rows[0].end_time,
        guestCount: b.guest_count || cur.rows[0].guest_count,
      };
      await checkHallCapacityAndConflict(
        { query },
        { id: req.user.organizationId, ...merged, excludeId: req.params.id }
      );
    }
    const allowed = ['hall_id','client_id','lead_id','quotation_id','event_type','event_date','start_time','end_time','guest_count','status','total_amount','notes'];
    const fields = [];
    const values = [];
    for (const k of allowed) if (b[k] !== undefined) { fields.push(`${k} = $${fields.length + 1}`); values.push(b[k]); }
    if (fields.length === 0) throw new HttpError(400, 'No fields to update');
    values.push(req.params.id, req.user.organizationId);
    const r = await query(
      `UPDATE events SET ${fields.join(', ')} WHERE id = $${fields.length + 1} AND organization_id = $${fields.length + 2} AND deleted_at IS NULL RETURNING *`,
      values
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Event not found');
    audit(req, { action: 'event.update', entityType: 'event', entityId: req.params.id, meta: b });
    res.json({ event: r.rows[0] });
  })
);

router.delete(
  '/:id',
  requirePerm('event.delete'),
  asyncHandler(async (req, res) => {
    const r = await query(
      `UPDATE events SET deleted_at = now() WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL RETURNING id`,
      [req.params.id, req.user.organizationId]
    );
    if (r.rowCount === 0) throw new HttpError(404, 'Event not found');
    audit(req, { action: 'event.delete', entityType: 'event', entityId: req.params.id });
    res.json({ ok: true });
  })
);

export default router;
