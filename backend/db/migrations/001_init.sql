-- =============================================================
-- 001_init.sql — Banquet Hall SaaS — full multi-tenant schema
-- All business tables carry organization_id for tenant isolation.
-- Uses soft-delete (deleted_at) on user-facing business data.
-- =============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =============== Plans & Organizations ===============

CREATE TABLE IF NOT EXISTS plans (
  id            TEXT PRIMARY KEY,           -- 'free' | 'starter' | 'pro'
  name          TEXT NOT NULL,
  max_halls     INTEGER NOT NULL DEFAULT 1,
  max_events_per_month INTEGER NOT NULL DEFAULT 50,
  whatsapp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  analytics_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  price_inr     INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO plans (id, name, max_halls, max_events_per_month, whatsapp_enabled, analytics_enabled, price_inr) VALUES
  ('free',    'Free',    1,   50,  FALSE, FALSE, 0),
  ('starter', 'Starter', 3,  500,  TRUE,  FALSE, 99900),
  ('pro',     'Pro',     999, 99999, TRUE,  TRUE,  299900)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS organizations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  slug            TEXT NOT NULL UNIQUE,
  plan_id         TEXT NOT NULL REFERENCES plans(id) DEFAULT 'free',
  phone           TEXT,
  email           TEXT,
  address         TEXT,
  gstin           TEXT,                              -- India GST number
  pan             TEXT,
  whatsapp_from   TEXT,                              -- per-tenant override
  timezone        TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  currency        TEXT NOT NULL DEFAULT 'INR',
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);

-- =============== Users + RBAC ===============

CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email           TEXT NOT NULL,
  password_hash   TEXT NOT NULL,
  full_name       TEXT NOT NULL,
  phone           TEXT,
  role            TEXT NOT NULL CHECK (role IN ('owner','manager','accountant','staff')),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE (organization_id, email)
);

CREATE INDEX IF NOT EXISTS idx_users_org ON users(organization_id) WHERE deleted_at IS NULL;

-- =============== Clients (customers / contacts) ===============

CREATE TABLE IF NOT EXISTS clients (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  phone           TEXT,
  email           TEXT,
  address         TEXT,
  city            TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_clients_org ON clients(organization_id) WHERE deleted_at IS NULL;

-- =============== Halls (venues) ===============

CREATE TABLE IF NOT EXISTS halls (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  capacity        INTEGER NOT NULL CHECK (capacity > 0),
  hourly_rate     NUMERIC(12,2) NOT NULL DEFAULT 0,
  description     TEXT,
  amenities       JSONB NOT NULL DEFAULT '[]'::jsonb,
  color           TEXT NOT NULL DEFAULT '#3b82f6',    -- for calendar UI
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_halls_org ON halls(organization_id) WHERE deleted_at IS NULL;

-- =============== Leads (CRM pipeline) ===============
-- A lead is an inquiry BEFORE it becomes an event. status moves through pipeline.

CREATE TABLE IF NOT EXISTS leads (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  phone           TEXT,
  email           TEXT,
  source          TEXT,                                -- walk-in / website / instagram / referral / other
  event_type      TEXT,                                -- wedding/birthday/corporate/other
  event_date      DATE,                                -- expected date
  guest_count     INTEGER,
  budget_inr      NUMERIC(12,2),
  hall_id         UUID REFERENCES halls(id) ON DELETE SET NULL,
  status          TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','qualified','quoted','won','lost')),
  assigned_to     UUID REFERENCES users(id) ON DELETE SET NULL,
  notes           TEXT,
  follow_up_at    TIMESTAMPTZ,                         -- next follow-up reminder
  last_contacted_at TIMESTAMPTZ,
  won_event_id    UUID,                                -- set when status='won' and event created
  lost_reason     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_leads_org_status ON leads(organization_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leads_followup   ON leads(organization_id, follow_up_at) WHERE deleted_at IS NULL AND status NOT IN ('won','lost');

-- =============== Quotations ===============
-- Quotation sent to a lead with price breakdown. May convert to event on accept.

CREATE TABLE IF NOT EXISTS quotations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lead_id         UUID REFERENCES leads(id) ON DELETE SET NULL,
  client_id       UUID REFERENCES clients(id) ON DELETE SET NULL,
  hall_id         UUID REFERENCES halls(id) ON DELETE SET NULL,
  quote_number    TEXT NOT NULL,
  event_type      TEXT,
  event_date      DATE,
  guest_count     INTEGER,
  valid_until     DATE,
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','rejected','expired')),
  subtotal        NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_total       NUMERIC(12,2) NOT NULL DEFAULT 0,
  grand_total     NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes           TEXT,
  terms           TEXT,
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  accepted_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE (organization_id, quote_number)
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id    UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  description     TEXT NOT NULL,
  qty             NUMERIC(12,2) NOT NULL DEFAULT 1,
  unit_price      NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_rate        NUMERIC(5,4) NOT NULL DEFAULT 0,     -- 0.18 for 18% GST
  line_total      NUMERIC(12,2) NOT NULL DEFAULT 0,
  sort_order      INTEGER NOT NULL DEFAULT 0
);

-- =============== Events (confirmed bookings) ===============

CREATE TABLE IF NOT EXISTS events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hall_id         UUID NOT NULL REFERENCES halls(id),
  client_id       UUID REFERENCES clients(id) ON DELETE SET NULL,
  lead_id         UUID REFERENCES leads(id) ON DELETE SET NULL,
  quotation_id    UUID REFERENCES quotations(id) ON DELETE SET NULL,
  event_number    TEXT NOT NULL,
  event_type      TEXT NOT NULL,                       -- wedding/birthday/corporate/other
  event_date      DATE NOT NULL,
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  guest_count     INTEGER NOT NULL CHECK (guest_count > 0),
  status          TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('inquiry','confirmed','cancelled','completed')),
  total_amount    NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE (organization_id, event_number)
);

CREATE INDEX IF NOT EXISTS idx_events_org_date ON events(organization_id, event_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_events_hall_date ON events(hall_id, event_date) WHERE deleted_at IS NULL;

-- =============== Vendors ===============

CREATE TABLE IF NOT EXISTS vendors (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  category        TEXT NOT NULL,                        -- catering/decoration/flowers/music/photography/security/other
  phone           TEXT,
  email           TEXT,
  address         TEXT,
  gstin           TEXT,
  bank_details    JSONB,                                -- {account, ifsc, name, upi}
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_vendors_org ON vendors(organization_id) WHERE deleted_at IS NULL;

-- =============== Expenses (linked to event or general) ===============

CREATE TABLE IF NOT EXISTS expenses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id        UUID REFERENCES events(id) ON DELETE SET NULL,
  vendor_id       UUID REFERENCES vendors(id) ON DELETE SET NULL,
  category        TEXT NOT NULL,                        -- catering/decoration/staff/utility/rent/transport/other
  description     TEXT NOT NULL,
  amount          NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  tax_included    BOOLEAN NOT NULL DEFAULT FALSE,
  incurred_on     DATE NOT NULL,
  paid_on         DATE,
  payment_method  TEXT,                                 -- cash/upi/card/bank/neft
  reference       TEXT,                                 -- txn id / UPI ref
  receipt_file_id UUID,                                 -- FK added after files table
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_expenses_org_event  ON expenses(organization_id, event_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_expenses_org_date   ON expenses(organization_id, incurred_on) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_expenses_org_vendor ON expenses(organization_id, vendor_id) WHERE deleted_at IS NULL;

-- =============== Payments (received from clients) ===============

CREATE TABLE IF NOT EXISTS payments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id        UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  amount          NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method          TEXT NOT NULL CHECK (method IN ('cash','upi','card','bank_transfer','cheque','other')),
  reference       TEXT,
  paid_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_org_event ON payments(organization_id, event_id);

-- =============== Event staff assignments ===============

CREATE TABLE IF NOT EXISTS event_staff (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id        UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id),
  role            TEXT NOT NULL,                        -- manager / captain / waiter / chef / security / housekeeping
  shift_start     TIMESTAMPTZ,
  shift_end       TIMESTAMPTZ,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============== File uploads (booking agreements, ID proofs, etc.) ===============

CREATE TABLE IF NOT EXISTS files (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category        TEXT NOT NULL,                        -- booking_agreement | id_proof | payment_receipt | event_contract | quotation | other
  original_name   TEXT NOT NULL,
  stored_name     TEXT NOT NULL,                        -- disk path or S3 key
  mime_type       TEXT NOT NULL,
  size_bytes      BIGINT NOT NULL,
  storage_driver  TEXT NOT NULL,                        -- 'local' or 's3'
  -- optional links
  event_id        UUID REFERENCES events(id) ON DELETE SET NULL,
  lead_id         UUID REFERENCES leads(id) ON DELETE SET NULL,
  client_id       UUID REFERENCES clients(id) ON DELETE SET NULL,
  quotation_id    UUID REFERENCES quotations(id) ON DELETE SET NULL,
  expense_id      UUID REFERENCES expenses(id) ON DELETE SET NULL,
  payment_id      UUID REFERENCES payments(id) ON DELETE SET NULL,
  uploaded_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_files_org ON files(organization_id);
CREATE INDEX IF NOT EXISTS idx_files_event ON files(event_id) WHERE event_id IS NOT NULL;

-- Now that files exists, link expense.receipt_file_id
ALTER TABLE expenses
  ADD CONSTRAINT fk_expenses_receipt FOREIGN KEY (receipt_file_id) REFERENCES files(id) ON DELETE SET NULL;

-- =============== Notifications (WhatsApp + email log) ===============

CREATE TABLE IF NOT EXISTS notifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  channel         TEXT NOT NULL CHECK (channel IN ('whatsapp','sms','email','in_app')),
  driver          TEXT NOT NULL,                        -- 'simulation' | 'interakt' | 'twilio' | etc.
  recipient       TEXT NOT NULL,                        -- phone or email
  template        TEXT NOT NULL,                        -- e.g. 'booking_confirmation', 'payment_reminder'
  payload         JSONB NOT NULL DEFAULT '{}'::jsonb,   -- rendered variables
  body            TEXT NOT NULL,                        -- rendered message
  status          TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','delivered','failed','read')),
  provider_id     TEXT,                                 -- returned by external provider
  error_message   TEXT,
  sent_at         TIMESTAMPTZ,
  delivered_at    TIMESTAMPTZ,
  read_at         TIMESTAMPTZ,
  -- optional context
  event_id        UUID REFERENCES events(id) ON DELETE SET NULL,
  lead_id         UUID REFERENCES leads(id) ON DELETE SET NULL,
  payment_id      UUID REFERENCES payments(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_org_created ON notifications(organization_id, created_at DESC);

-- =============== Audit log ===============

CREATE TABLE IF NOT EXISTS audit_logs (
  id              BIGSERIAL PRIMARY KEY,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
  action          TEXT NOT NULL,                        -- e.g. 'event.create', 'invoice.update', 'login'
  entity_type     TEXT,                                 -- 'event' | 'lead' | etc.
  entity_id       TEXT,                                 -- string for cross-entity support
  meta            JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip              TEXT,
  user_agent      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_org_created ON audit_logs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user        ON audit_logs(user_id, created_at DESC);

-- =============== updated_at trigger ===============

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY['organizations','users','clients','halls','leads','quotations','events','vendors','expenses'])
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END $$;
