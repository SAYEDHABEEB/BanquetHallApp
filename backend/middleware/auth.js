// middleware/auth.js — JWT auth, multi-tenant scoping, RBAC role checks
import { verifyToken } from '../lib/auth.js';
import { query } from '../db/pool.js';

/**
 * Authenticate the request from the Authorization: Bearer <jwt> header.
 * Loads the user + their organization and attaches them to req.
 */
export async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  try {
    const decoded = verifyToken(token);
    const r = await query(
      `SELECT u.id, u.email, u.full_name, u.role, u.organization_id, u.is_active,
              o.name AS org_name, o.slug AS org_slug, o.plan_id
         FROM users u
         JOIN organizations o ON o.id = u.organization_id
        WHERE u.id = $1 AND u.deleted_at IS NULL`,
      [decoded.sub]
    );
    if (r.rowCount === 0) return res.status(401).json({ error: 'User not found' });
    const u = r.rows[0];
    if (!u.is_active) return res.status(403).json({ error: 'User is inactive' });
    req.user = {
      id: u.id,
      email: u.email,
      full_name: u.full_name,
      role: u.role,
      organizationId: u.organization_id,
      orgName: u.org_name,
      orgSlug: u.org_slug,
      planId: u.plan_id,
    };
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Require one of the given roles.
 *   requireRole('owner', 'manager')
 * Owner is implicitly allowed to do anything if you pass it explicitly.
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Forbidden — requires one of: ${roles.join(', ')}` });
    }
    next();
  };
}

/**
 * RBAC matrix — the single source of truth for which role can do what.
 * Each route references this via requirePerm('event.create') etc.
 */
export const PERMISSIONS = {
  owner: [
    'org.*', 'user.*', 'hall.*', 'client.*', 'event.*', 'lead.*', 'quotation.*',
    'expense.*', 'vendor.*', 'payment.*', 'file.*', 'analytics.*', 'notification.*', 'audit.*',
  ],
  manager: [
    'hall.*', 'client.*', 'event.*', 'lead.*', 'quotation.*', 'expense.read', 'expense.create',
    'vendor.*', 'payment.create', 'payment.read', 'file.*', 'notification.*', 'analytics.read',
  ],
  accountant: [
    'event.read', 'expense.*', 'payment.*', 'vendor.read', 'analytics.read', 'audit.read', 'file.*', 'client.read',
  ],
  staff: [
    'hall.read', 'event.read', 'event.update', 'lead.read', 'lead.update',
    'client.read', 'file.read', 'file.create',
  ],
};

export function can(role, perm) {
  const perms = PERMISSIONS[role] || [];
  if (perms.includes('*')) return true;
  if (perms.includes(perm)) return true;
  // wildcard match: e.g. perm='event.create' matches perms 'event.*'
  const [ns] = perm.split('.');
  if (ns && perms.includes(`${ns}.*`)) return true;
  return false;
}

export function requirePerm(...perms) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
    const ok = perms.every((p) => can(req.user.role, p));
    if (!ok) return res.status(403).json({ error: `Forbidden — missing: ${perms.join(', ')}` });
    next();
  };
}
