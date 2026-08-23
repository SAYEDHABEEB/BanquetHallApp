// routes/calendar.js — monthly / weekly calendar view of all hall bookings
import { Router } from 'express';
import { query } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../lib/validate.js';

const router = Router();
router.use(authRequired);

router.get(
  '/',
  requirePerm('event.read'),
  asyncHandler(async (req, res) => {
    const { from, to, hall_id } = req.query;
    if (!from || !to) throw new HttpError(400, 'from and to are required (YYYY-MM-DD)');
    const params = [req.user.organizationId, from, to];
    let where = `e.organization_id = $1 AND e.deleted_at IS NULL AND e.event_date BETWEEN $2 AND $3`;
    if (hall_id) { params.push(hall_id); where += ` AND e.hall_id = $${params.length}`; }

    const events = await query(
      `SELECT e.id, e.event_number, e.event_type, e.event_date, e.start_time, e.end_time, e.guest_count, e.status,
              h.id AS hall_id, h.name AS hall_name, h.color AS hall_color, c.name AS client_name
         FROM events e
         LEFT JOIN halls h ON h.id = e.hall_id
         LEFT JOIN clients c ON c.id = e.client_id
        WHERE ${where} ORDER BY e.event_date ASC, e.start_time ASC`,
      params
    );
    res.json({ events: events.rows });
  })
);

export default router;
