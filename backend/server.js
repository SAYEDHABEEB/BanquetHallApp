// server.js — Express bootstrap with multi-tenant SaaS wiring
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { config } from './lib/config.js';
import { ping as dbPing, closePool } from './db/pool.js';
import { runMigrations } from './db/migrate.js';

import { errorHandler, notFound, HttpError } from './lib/validate.js';
import { authRequired } from './middleware/auth.js';

import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import hallRoutes from './routes/halls.js';
import clientRoutes from './routes/clients.js';
import leadRoutes from './routes/leads.js';
import quotationRoutes from './routes/quotations.js';
import eventRoutes from './routes/events.js';
import calendarRoutes from './routes/calendar.js';
import expenseRoutes from './routes/expenses.js';
import vendorRoutes from './routes/vendors.js';
import paymentRoutes from './routes/payments.js';
import fileRoutes from './routes/files.js';
import notificationRoutes from './routes/notifications.js';
import analyticsRoutes from './routes/analytics.js';
import auditRoutes from './routes/audit.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: config.CORS_ORIGIN === '*' ? true : config.CORS_ORIGIN.split(','), credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.use(morgan(config.NODE_ENV === 'production' ? 'combined' : 'dev'));

// --- Health & root info ---
app.get('/api/health', async (req, res) => {
  try {
    const ok = await dbPing();
    res.json({ ok, db: ok, time: new Date().toISOString(), env: config.NODE_ENV });
  } catch (e) {
    res.status(500).json({ ok: false, db: false, error: e.message });
  }
});

app.get('/api', (req, res) => {
  res.json({
    name: 'Banquet Hall SaaS API',
    version: '2.0.0',
    docs: 'See /api endpoints below — all require Bearer token except /auth/login and /health',
    endpoints: [
      'POST   /api/auth/login',
      'GET    /api/auth/me',
      'POST   /api/auth/register         (owner)',
      'GET    /api/users                 (owner / manager)',
      'PATCH  /api/users/:id             (owner)',
      'DELETE /api/users/:id             (owner)',
      'GET    /api/halls',
      'POST   /api/halls                 (owner / manager)',
      'PATCH  /api/halls/:id             (owner / manager)',
      'DELETE /api/halls/:id             (owner)',
      'GET    /api/clients',
      'POST   /api/clients',
      'PATCH  /api/clients/:id',
      'DELETE /api/clients/:id',
      'GET    /api/leads                 (?status=&follow_up_due=)',
      'POST   /api/leads',
      'PATCH  /api/leads/:id',
      'POST   /api/leads/:id/follow-up',
      'DELETE /api/leads/:id',
      'GET    /api/quotations',
      'GET    /api/quotations/:id',
      'POST   /api/quotations',
      'PATCH  /api/quotations/:id',
      'POST   /api/quotations/:id/items',
      'DELETE /api/quotations/:id/items/:itemId',
      'POST   /api/quotations/:id/send',
      'DELETE /api/quotations/:id',
      'GET    /api/events',
      'GET    /api/events/:id',
      'POST   /api/events',
      'PATCH  /api/events/:id',
      'DELETE /api/events/:id',
      'GET    /api/calendar?from=&to=',
      'GET    /api/expenses',
      'POST   /api/expenses',
      'PATCH  /api/expenses/:id',
      'DELETE /api/expenses/:id',
      'GET    /api/vendors',
      'POST   /api/vendors',
      'PATCH  /api/vendors/:id',
      'DELETE /api/vendors/:id',
      'GET    /api/payments',
      'GET    /api/payments/summary',
      'POST   /api/payments',
      'DELETE /api/payments/:id',
      'POST   /api/files/upload          (multipart/form-data: file, category, optional event_id/lead_id/...)',
      'GET    /api/files',
      'GET    /api/files/:id/download',
      'DELETE /api/files/:id',
      'GET    /api/notifications',
      'POST   /api/notifications/send',
      'GET    /api/analytics/dashboard',
      'GET    /api/analytics/revenue?period=',
      'GET    /api/analytics/event-profit',
      'GET    /api/analytics/repeat-customers',
      'GET    /api/audit                 (owner / accountant)',
    ],
  });
});

// --- API routes ---
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/halls', hallRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/audit', auditRoutes);

// --- 404 for unknown API paths ---
app.use('/api', notFound);

// --- Static frontend (if built) ---
const STATIC_DIR = process.env.STATIC_DIR || path.resolve(__dirname, '../frontend/dist');
if (fs.existsSync(STATIC_DIR)) {
  app.use(express.static(STATIC_DIR, { maxAge: '1h', index: 'index.html' }));
  app.get(/^\/(?!api\/).*/, (req, res) => {
    res.sendFile(path.join(STATIC_DIR, 'index.html'));
  });
  console.log(`✓ Serving frontend from ${STATIC_DIR}`);
}

// --- Error handler (last) ---
app.use(errorHandler);

// --- Boot ---
async function start() {
  // Run migrations on every start (idempotent — tracks in schema_migrations)
  await runMigrations();
  const port = config.PORT;
  const host = config.HOST;
  const server = app.listen(port, host, () => {
    console.log(`✓ Banquet Hall API listening on http://${host}:${port}`);
    console.log(`  env: ${config.NODE_ENV}`);
    console.log(`  whatsapp: ${config.WHATSAPP_DRIVER}`);
  });
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, async () => {
      console.log(`\n${sig} received, shutting down…`);
      server.close(async () => { await closePool(); process.exit(0); });
    });
  }
}

start().catch((e) => {
  console.error('[start] FAILED:', e);
  process.exit(1);
});

export default app;
