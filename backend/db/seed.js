// db/seed.js — seed default organization, owner, halls, menu items, lead, event
import bcrypt from 'bcryptjs';
import { pool, withTx } from './pool.js';

const DEFAULT_ORG = {
  name: 'Royal Banquet Hall',
  slug: 'royal-banquet',
  plan_id: 'pro',
  phone: '+91-9876543210',
  email: 'admin@royalbanquet.test',
  address: '12 Park Avenue, Mumbai',
  gstin: '27ABCDE1234F1Z5',
  pan: 'ABCDE1234F',
};

const DEFAULT_OWNER = {
  email: 'owner@royalbanquet.test',
  password: 'Owner@2026',
  full_name: 'Site Owner',
  phone: '+91-9876543210',
  role: 'owner',
};

const DEFAULT_STAFF = [
  { email: 'manager@royalbanquet.test',  password: 'Manager@2026', full_name: 'Mira Manager',   phone: '+91-9876543211', role: 'manager' },
  { email: 'accountant@royalbanquet.test', password: 'Account@2026', full_name: 'Anil Accounts', phone: '+91-9876543212', role: 'accountant' },
  { email: 'staff@royalbanquet.test',     password: 'Staff@2026',   full_name: 'Sam Staff',      phone: '+91-9876543213', role: 'staff' },
];

const DEFAULT_HALLS = [
  { name: 'Grand Ballroom',  capacity: 500, hourly_rate: 25000, color: '#3b82f6', description: 'Flagship venue — marble floors, crystal chandeliers, stage, separate entrance.', amenities: ['Stage','Dance floor','AV system','Bridal suite','Bar'] },
  { name: 'Emerald Hall',    capacity: 200, hourly_rate: 12000, color: '#10b981', description: 'Mid-size hall with garden view, ideal for receptions and corporate.',            amenities: ['Garden view','Projector','Stage'] },
  { name: 'Garden Room',     capacity: 80,  hourly_rate:  6000, color: '#f59e0b', description: 'Cozy banquet space with private outdoor area.',                                 amenities: ['Outdoor seating','AC','Sound system'] },
];

const DEFAULT_VENDORS = [
  { name: 'Spice Kitchen Caterers', category: 'catering',    phone: '+91-9000000001', email: 'orders@spicekitchen.test', gstin: '27AAACS1234A1Z5' },
  { name: 'Bloom & Petal Decor',     category: 'decoration',  phone: '+91-9000000002', email: 'hello@bloom.test' },
  { name: 'Rhythm Sound Co',         category: 'music',       phone: '+91-9000000003', email: 'bookings@rhythm.test' },
  { name: 'Capture Moments',         category: 'photography', phone: '+91-9000000004', email: 'studio@capture.test' },
];

export async function runSeed({ silent = false } = {}) {
  const log = (...a) => { if (!silent) console.log('[seed]', ...a); };
  return withTx(async (c) => {
    // 1. Default org
    const orgRow = await c.query(
      `INSERT INTO organizations (name, slug, plan_id, phone, email, address, gstin, pan)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
       RETURNING *`,
      [DEFAULT_ORG.name, DEFAULT_ORG.slug, DEFAULT_ORG.plan_id, DEFAULT_ORG.phone, DEFAULT_ORG.email, DEFAULT_ORG.address, DEFAULT_ORG.gstin, DEFAULT_ORG.pan]
    );
    const org = orgRow.rows[0];
    log('org:', org.id, org.name);

    // 2. Owner
    const ownerHash = await bcrypt.hash(DEFAULT_OWNER.password, 10);
    const ownerRow = await c.query(
      `INSERT INTO users (organization_id, email, password_hash, full_name, phone, role)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (organization_id, email) DO UPDATE SET full_name = EXCLUDED.full_name
       RETURNING id, email, role`,
      [org.id, DEFAULT_OWNER.email, ownerHash, DEFAULT_OWNER.full_name, DEFAULT_OWNER.phone, DEFAULT_OWNER.role]
    );
    log('owner:', ownerRow.rows[0].email);

    // 3. Other staff
    for (const u of DEFAULT_STAFF) {
      const hash = await bcrypt.hash(u.password, 10);
      await c.query(
        `INSERT INTO users (organization_id, email, password_hash, full_name, phone, role)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (organization_id, email) DO NOTHING`,
        [org.id, u.email, hash, u.full_name, u.phone, u.role]
      );
    }
    log('staff seeded:', DEFAULT_STAFF.length);

    // 4. Halls
    for (const h of DEFAULT_HALLS) {
      await c.query(
        `INSERT INTO halls (organization_id, name, capacity, hourly_rate, description, amenities, color)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT DO NOTHING`,
        [org.id, h.name, h.capacity, h.hourly_rate, h.description, JSON.stringify(h.amenities), h.color]
      );
    }
    log('halls seeded:', DEFAULT_HALLS.length);

    // 5. Vendors
    for (const v of DEFAULT_VENDORS) {
      await c.query(
        `INSERT INTO vendors (organization_id, name, category, phone, email, gstin)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT DO NOTHING`,
        [org.id, v.name, v.category, v.phone, v.email, v.gstin || null]
      );
    }
    log('vendors seeded:', DEFAULT_VENDORS.length);

    return { org, owner: ownerRow.rows[0] };
  });
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  (async () => {
    try {
      const r = await runSeed();
      console.log('[seed] OK', r);
      await pool.end();
    } catch (e) {
      console.error('[seed] FAILED:', e.message);
      process.exit(1);
    }
  })();
}
