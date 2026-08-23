# Banquet Hall Management — v2 (Multi-tenant SaaS)

A production-ready web app for running a banquet hall business. Multi-tenant, PostgreSQL-backed, role-based access, real-time calendar, CRM, quotations, expenses, file uploads, audit logs, and WhatsApp notifications (with Interakt simulation mode).

## 🌐 Live demo

**URL:** https://disc-exercise-stripes-fails.trycloudflare.com

> ⚠️ This is a quick Cloudflare tunnel for demo purposes. For permanent hosting, see the [Deployment](#deployment) section below.

**Login credentials** (seeded for the demo organization "Royal Banquet Hall"):

| Role       | Email                              | Password       |
|------------|------------------------------------|----------------|
| Owner      | owner@royalbanquet.test            | `Owner@2026`   |
| Manager    | manager@royalbanquet.test          | `Manager@2026` |
| Accountant | accountant@royalbanquet.test       | `Account@2026` |
| Staff      | staff@royalbanquet.test            | `Staff@2026`   |

## What's in the box

| Module                | Description |
|-----------------------|-------------|
| **Multi-tenant**      | Each organization is fully isolated. `organization_id` on every business table. |
| **Plans**             | `free`, `starter`, `pro` — per-tenant plan tracking (no real billing yet, just schema). |
| **Auth + RBAC**       | JWT, bcrypt, 4 roles with a permission matrix (`owner`/`manager`/`accountant`/`staff`). |
| **Halls**             | Multi-venue with capacity, hourly rate, color coding, amenities. |
| **Clients**           | CRM-style contact directory. |
| **Leads**             | Inquiry pipeline: `new → contacted → qualified → quoted → won/lost` with follow-up reminders. |
| **Quotations**        | Multi-line-item builder with auto-calculated subtotal/tax/grand total, status workflow, send to lead (triggers WhatsApp sim). |
| **Events**            | Confirmed bookings with automatic double-booking + capacity checks. |
| **Calendar**          | Monthly + weekly view of all hall bookings, color-coded per hall. |
| **Payments**          | Per-event payment recording with summary by method. |
| **Expenses**          | Per-event or general expenses, vendor-linked, cost categories. |
| **Vendors**           | Vendor directory with category, GSTIN, bank details. |
| **File uploads**      | Booking agreements, ID proofs, payment receipts, event contracts (PDF, images, Word, Excel). |
| **WhatsApp**          | Interakt integration with **simulation mode** — every send is logged to the `notifications` table. Flip `WHATSAPP_DRIVER=interakt` + `INTERAKT_API_KEY` to go live, no code changes. |
| **Notifications log** | Browse every WhatsApp/SMS/email sent, with status, template, and rendered body. |
| **Analytics**         | Dashboard with revenue, profit, hall utilization, top clients. Deep analytics with time-series revenue, per-event profit, repeat customers. |
| **Audit log**         | Every authenticated mutation is recorded (who/what/when/IP). |

## Tech stack

| Layer    | Choice                              |
|----------|-------------------------------------|
| Backend  | Node 20+ / Express 4 / PostgreSQL 15 |
| Auth     | JWT (`jsonwebtoken`) + `bcryptjs`   |
| Validation | `zod`                             |
| Pool     | `pg` with `Pool` + transactions     |
| Migrations | Hand-rolled runner (`db/migrate.js`), idempotent |
| Frontend | Vite + React 18 + Tailwind          |
| Server state | TanStack Query                  |
| Charts   | recharts                            |
| Uploads  | `multer` to local disk (S3 driver is a drop-in replacement) |

## Quick start (local)

```bash
# 1. Postgres — bring your own (15+)
createdb banquet_dev
createuser -P banquet        # set password to "banquet_dev_2026" or update .env

# 2. Backend
cd backend
cp .env.example .env
# edit DATABASE_URL and JWT_SECRET if needed
npm install
npm run migrate
npm run seed
npm start                    # → http://localhost:4000

# 3. Frontend (separate terminal)
cd frontend
cp .env.example .env         # leave VITE_API_URL blank for dev — Vite proxies /api
npm install
npm run dev                  # → http://localhost:5173
```

Sign in at `http://localhost:5173/login` with any of the seeded users.

## Deployment

### Option A — Docker Compose (production-ish, single host)

```bash
cp .env.example .env
# Edit POSTGRES_PASSWORD, JWT_SECRET, CORS_ORIGIN, INTERAKT_API_KEY (if using real WhatsApp)
docker compose up -d --build
# API at http://your-host:4000
```

### Option B — Render / Railway (recommended for production)

1. **Database**: provision a managed PostgreSQL (Render, Railway, Neon, Supabase, etc.). Copy the connection string.
2. **Backend service**:
   - Build command: `cd backend && npm install`
   - Start command: `cd backend && node server.js` (migrations run on every start)
   - Env vars: `DATABASE_URL`, `JWT_SECRET`, `NODE_ENV=production`, `CORS_ORIGIN`, `WHATSAPP_DRIVER`, `INTERAKT_API_KEY`
   - Health check path: `/api/health`
3. **Frontend**:
   - Build command: `cd frontend && npm install && npm run build`
   - Output dir: `frontend/dist`
   - Env var at build time: `VITE_API_URL` = the backend's public URL **without** trailing `/api` (e.g. `https://banquet-api.onrender.com`)
   - Serve `dist/` via any static host (Render Static Site, Vercel, Netlify, S3+CloudFront).
4. **Files**: this build uses local disk. For multi-instance deploys, switch `UPLOAD_DRIVER=s3` and set AWS creds. (Driver is already wired, just plug it in.)

### Option C — Vercel (frontend) + Render (backend)

Same as Option B but Vercel for the static site is the fastest path.

## Switching WhatsApp from simulation → live

```env
# .env
WHATSAPP_DRIVER=interakt
INTERAKT_API_KEY=your-interakt-api-key
INTERAKT_BASE_URL=https://api.interakt.ai/v1
```

That's it — no code change, no redeploy of frontend. New sends go to Interakt's HTTP API; existing log rows are untouched. (The dispatcher in `services/whatsapp.js` is structured to accept additional providers — Twilio, etc. — without touching the rest of the codebase.)

## Smoke test

```bash
# Backend must be running on port 4000 (or set BASE=...)
bash test-smoke.sh
```

Exercises auth (owner + staff + accountant), CRUD across all modules, double-booking check, capacity check, RBAC enforcement, WhatsApp simulation, audit log.

## Architecture

```
┌────────────────────┐  REST  ┌────────────────────┐
│ React + Vite       │ ─────► │ Express + zod      │
│ (frontend)         │  JSON  │ (backend)          │
│ TanStack Query     │  + JWT │ node-pg Pool       │
│ Tailwind + Recharts│ ◄────── │ (PostgreSQL 15)    │
└────────────────────┘        └────────────────────┘
                                      │
                       ┌──────────────┼───────────────┐
                       ▼              ▼               ▼
                  ┌────────┐    ┌──────────┐    ┌────────────┐
                  │ multer │    │ Interakt │    │ audit_logs │
                  │ (local)│    │  / sim   │    │ (per org)  │
                  └────────┘    └──────────┘    └────────────┘
```

## Project layout

```
banquet-hall-v2/
├── backend/
│   ├── server.js          # Express bootstrap, route mount, static fallback
│   ├── db/
│   │   ├── pool.js        # pg Pool + withTx()
│   │   ├── migrate.js     # idempotent SQL migration runner
│   │   ├── seed.js        # seed default org + users + halls + vendors
│   │   └── migrations/001_init.sql  # 17 tables
│   ├── routes/            # auth, halls, clients, leads, quotations, events,
│   │                      # calendar, expenses, vendors, payments, files,
│   │                      # notifications, analytics, audit, users
│   ├── middleware/        # auth (JWT + RBAC), audit
│   ├── lib/               # config, auth, validate, sequence
│   ├── services/          # whatsapp (Interakt sim), uploads (multer)
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/client.js          # axios + JWT interceptor
│   │   ├── context/AuthContext.jsx
│   │   ├── components/            # Layout (sidebar+topbar), Modal, Badges, ProtectedRoute
│   │   ├── pages/                 # 14 pages — Login, Dashboard, Calendar, Events,
│   │   │                          # EventDetail, Leads, LeadDetail, Quotations,
│   │   │                          # QuotationDetail, Clients, Halls, Vendors,
│   │   │                          # Payments, Expenses, Notifications, Files,
│   │   │                          # Analytics, Audit, Users
│   │   └── lib/format.js
│   ├── index.html
│   ├── vite.config.js     # dev proxy to backend
│   ├── tailwind.config.js
│   └── package.json
├── docker-compose.yml     # postgres + backend
├── test-smoke.sh          # full-stack smoke test
└── README.md              # ← you are here
```

## API quick reference

| Module        | Endpoints |
|---------------|-----------|
| Auth          | `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/register` (owner) |
| Users         | `GET/PATCH/DELETE /api/users/:id` (owner) |
| Halls         | `GET/POST/PATCH/DELETE /api/halls` |
| Clients       | `GET/POST/PATCH/DELETE /api/clients` |
| Leads         | `GET/POST/PATCH/DELETE /api/leads`, `POST /api/leads/:id/follow-up` |
| Quotations    | `GET/POST/PATCH/DELETE /api/quotations`, `POST /api/quotations/:id/items`, `POST /api/quotations/:id/send` |
| Events        | `GET/POST/PATCH/DELETE /api/events` (filters: `?date_from=&date_to=&hall_id=&status=`) |
| Calendar      | `GET /api/calendar?from=&to=&hall_id=` |
| Expenses      | `GET/POST/PATCH/DELETE /api/expenses` |
| Vendors       | `GET/POST/PATCH/DELETE /api/vendors` |
| Payments      | `GET/POST/DELETE /api/payments`, `GET /api/payments/summary` |
| Files         | `POST /api/files/upload` (multipart), `GET /api/files`, `GET /api/files/:id/download`, `DELETE /api/files/:id` |
| Notifications | `GET /api/notifications`, `POST /api/notifications/send` |
| Analytics     | `GET /api/analytics/dashboard`, `GET /api/analytics/revenue?period=`, `GET /api/analytics/event-profit`, `GET /api/analytics/repeat-customers` |
| Audit         | `GET /api/audit?action=&entity_type=&user_id=` |

For the full list with auth requirements: `GET /api` on the running server.

## What's *not* in this build (intentionally)

- **Payment gateway** — no Razorpay/Stripe integration. Plan tracking is in the schema; add a billing module when needed.
- **S3 file storage** — the upload service has the driver abstraction; just plug in your AWS keys.
- **Real WhatsApp** — simulation mode is on by default. Add Interakt creds to `.env` and it goes live.
- **Calendar drag-and-drop** — current calendar shows events; drag-to-reschedule is a follow-up.

## License

MIT — built for a real banquet hall, free to adapt.
