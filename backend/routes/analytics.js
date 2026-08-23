// routes/analytics.js — dashboard summary, revenue, profit, hall utilization
import { Router } from 'express';
import { query } from '../db/pool.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../lib/validate.js';

const router = Router();
router.use(authRequired);

router.get(
  '/dashboard',
  requirePerm('analytics.read'),
  asyncHandler(async (req, res) => {
    const org = req.user.organizationId;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthStartIso = monthStart.toISOString().slice(0, 10);
    const today = now.toISOString().slice(0, 10);
    const next7 = new Date(now); next7.setDate(next7.getDate() + 7); const next7Iso = next7.toISOString().slice(0, 10);

    const [totals, revenue, upcoming, topClients, hallStats, profitRow, plan] = await Promise.all([
      query(
        `SELECT
           (SELECT COUNT(*)::int FROM events WHERE organization_id = $1 AND deleted_at IS NULL AND event_date >= $2) AS events_this_month,
           (SELECT COUNT(*)::int FROM leads  WHERE organization_id = $1 AND deleted_at IS NULL AND status NOT IN ('won','lost')) AS active_leads,
           (SELECT COUNT(*)::int FROM events WHERE organization_id = $1 AND deleted_at IS NULL AND event_date BETWEEN $3 AND $4) AS upcoming_events`,
        [org, monthStartIso, today, next7Iso]
      ),
      query(
        `SELECT COALESCE(SUM(amount),0)::float AS total
           FROM payments WHERE organization_id = $1 AND paid_at >= $2`,
        [org, monthStart.toISOString()]
      ),
      query(
        `SELECT e.id, e.event_number, e.event_type, e.event_date, e.start_time, h.name AS hall_name, c.name AS client_name
           FROM events e
           LEFT JOIN halls h ON h.id = e.hall_id
           LEFT JOIN clients c ON c.id = e.client_id
          WHERE e.organization_id = $1 AND e.deleted_at IS NULL
            AND e.event_date BETWEEN $2 AND $3 AND e.status IN ('confirmed','inquiry')
          ORDER BY e.event_date ASC, e.start_time ASC LIMIT 10`,
        [org, today, next7Iso]
      ),
      query(
        `SELECT c.id, c.name, COALESCE(SUM(p.amount),0)::float AS revenue, COUNT(DISTINCT p.event_id)::int AS events
           FROM clients c
           LEFT JOIN events e ON e.client_id = c.id AND e.deleted_at IS NULL
           LEFT JOIN payments p ON p.event_id = e.id
          WHERE c.organization_id = $1 AND c.deleted_at IS NULL
          GROUP BY c.id
          HAVING COALESCE(SUM(p.amount),0) > 0
          ORDER BY revenue DESC LIMIT 5`,
        [org]
      ),
      query(
        `SELECT h.id, h.name, h.capacity, COUNT(e.id)::int AS bookings
           FROM halls h LEFT JOIN events e ON e.hall_id = h.id AND e.deleted_at IS NULL AND e.event_date >= $2
          WHERE h.organization_id = $1 AND h.deleted_at IS NULL
          GROUP BY h.id ORDER BY h.name`,
        [org, monthStartIso]
      ),
      query(
        `SELECT
           COALESCE((SELECT SUM(amount) FROM payments WHERE organization_id = $1 AND paid_at >= $2),0)::float AS revenue,
           COALESCE((SELECT SUM(amount) FROM expenses WHERE organization_id = $1 AND incurred_on >= $2 AND deleted_at IS NULL),0)::float AS costs`,
        [org, monthStartIso]
      ),
      query(`SELECT p.* FROM plans p JOIN organizations o ON o.plan_id = p.id WHERE o.id = $1`, [org]),
    ]);

    const t = totals.rows[0];
    const profit = Number(profitRow.rows[0].revenue) - Number(profitRow.rows[0].costs);

    res.json({
      generated_at: new Date().toISOString(),
      events_this_month: t.events_this_month,
      active_leads: t.active_leads,
      upcoming_events: t.upcoming_events,
      revenue_this_month: Number(revenue.rows[0].total),
      profit_this_month: profit,
      costs_this_month: Number(profitRow.rows[0].costs),
      upcoming_list: upcoming.rows,
      top_clients: topClients.rows,
      hall_stats: hallStats.rows,
      plan: plan.rows[0] || null,
    });
  })
);

router.get(
  '/revenue',
  requirePerm('analytics.read'),
  asyncHandler(async (req, res) => {
    const { period = 'month', from, to } = req.query;
    const org = req.user.organizationId;
    const fromD = from ? new Date(from) : new Date(new Date().getFullYear(), new Date().getMonth() - 11, 1);
    const toD   = to   ? new Date(to)   : new Date();
    const trunc = period === 'year' ? 'year' : period === 'quarter' ? 'quarter' : 'month';
    const r = await query(
      `SELECT date_trunc($3, paid_at) AS bucket, COALESCE(SUM(amount),0)::float AS total
         FROM payments WHERE organization_id = $1 AND paid_at BETWEEN $2 AND $4
        GROUP BY bucket ORDER BY bucket ASC`,
      [org, fromD.toISOString(), trunc, toD.toISOString()]
    );
    res.json({ period, from: fromD, to: toD, series: r.rows });
  })
);

router.get(
  '/event-profit',
  requirePerm('analytics.read'),
  asyncHandler(async (req, res) => {
    const org = req.user.organizationId;
    const r = await query(
      `SELECT e.id, e.event_number, e.event_type, e.event_date, e.total_amount::float AS revenue,
              COALESCE(SUM(ex.amount),0)::float AS costs,
              (e.total_amount - COALESCE(SUM(ex.amount),0))::float AS profit
         FROM events e
         LEFT JOIN expenses ex ON ex.event_id = e.id AND ex.deleted_at IS NULL
        WHERE e.organization_id = $1 AND e.deleted_at IS NULL
        GROUP BY e.id
        ORDER BY e.event_date DESC LIMIT 100`,
      [org]
    );
    res.json({ events: r.rows });
  })
);

router.get(
  '/repeat-customers',
  requirePerm('analytics.read'),
  asyncHandler(async (req, res) => {
    const org = req.user.organizationId;
    const r = await query(
      `SELECT c.id, c.name, c.phone, COUNT(e.id)::int AS events_count, COALESCE(SUM(p.amount),0)::float AS lifetime_revenue
         FROM clients c
         JOIN events e ON e.client_id = c.id AND e.deleted_at IS NULL
         LEFT JOIN payments p ON p.event_id = e.id
        WHERE c.organization_id = $1 AND c.deleted_at IS NULL
        GROUP BY c.id HAVING COUNT(e.id) > 1
        ORDER BY events_count DESC, lifetime_revenue DESC LIMIT 50`,
      [org]
    );
    res.json({ repeat_customers: r.rows });
  })
);

export default router;
