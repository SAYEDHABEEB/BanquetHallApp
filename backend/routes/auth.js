// routes/auth.js — login, me, register (admin/owner only)
import { Router } from 'express';
import { z } from 'zod';
import { query, withTx } from '../db/pool.js';
import { verifyPassword, hashPassword, signToken } from '../lib/auth.js';
import { authRequired, requirePerm } from '../middleware/auth.js';
import { audit } from '../middleware/audit.js';
import { validate, asyncHandler, HttpError } from '../lib/validate.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post(
  '/login',
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const r = await query(
      `SELECT u.*, o.slug AS org_slug, o.plan_id, o.is_active AS org_active
         FROM users u JOIN organizations o ON o.id = u.organization_id
        WHERE LOWER(u.email) = LOWER($1) AND u.deleted_at IS NULL`,
      [email]
    );
    if (r.rowCount === 0) throw new HttpError(401, 'Invalid credentials');
    const u = r.rows[0];
    if (!u.org_active) throw new HttpError(403, 'Organization is inactive');
    if (!u.is_active) throw new HttpError(403, 'Account is inactive');
    const ok = await verifyPassword(password, u.password_hash);
    if (!ok) throw new HttpError(401, 'Invalid credentials');

    await query('UPDATE users SET last_login_at = now() WHERE id = $1', [u.id]);
    const token = signToken({ sub: u.id, org: u.organization_id, role: u.role });

    req.user = { id: u.id, organizationId: u.organization_id, role: u.role };
    audit(req, { action: 'auth.login', entityType: 'user', entityId: u.id });

    res.json({
      token,
      user: {
        id: u.id,
        email: u.email,
        full_name: u.full_name,
        role: u.role,
        organization_id: u.organization_id,
        org_slug: u.org_slug,
        plan_id: u.plan_id,
      },
    });
  })
);

router.get(
  '/me',
  authRequired,
  asyncHandler(async (req, res) => {
    const r = await query(
      `SELECT u.id, u.email, u.full_name, u.role, u.phone, u.organization_id, u.created_at,
              o.name AS org_name, o.slug AS org_slug, o.plan_id, o.currency, o.timezone
         FROM users u JOIN organizations o ON o.id = u.organization_id
        WHERE u.id = $1`,
      [req.user.id]
    );
    res.json({ user: r.rows[0] });
  })
);

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  full_name: z.string().min(1).max(120),
  role: z.enum(['owner', 'manager', 'accountant', 'staff']),
  phone: z.string().max(30).optional().nullable(),
});

router.post(
  '/register',
  authRequired,
  requirePerm('user.create'),
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const hash = await hashPassword(req.body.password);
    try {
      const r = await query(
        `INSERT INTO users (organization_id, email, password_hash, full_name, role, phone)
         VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING id, email, full_name, role, phone, created_at`,
        [req.user.organizationId, req.body.email, hash, req.body.full_name, req.body.role, req.body.phone || null]
      );
      audit(req, { action: 'user.create', entityType: 'user', entityId: r.rows[0].id, meta: { role: r.rows[0].role } });
      res.status(201).json({ user: r.rows[0] });
    } catch (e) {
      if (e.code === '23505') throw new HttpError(409, 'A user with that email already exists');
      throw e;
    }
  })
);

export default router;
