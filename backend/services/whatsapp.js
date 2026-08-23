// services/whatsapp.js — WhatsApp / Interakt integration with simulation mode
// In simulation mode, every "send" is persisted to the notifications table
// and can be inspected via /api/notifications. Switching to live mode is
// purely a configuration change (WHATSAPP_DRIVER=interakt + INTERAKT_API_KEY).

import { query } from '../db/pool.js';
import { config } from '../lib/config.js';
import { v4 as uuid } from 'uuid';

/* ------------------------------------------------------------------
   Template rendering
   ------------------------------------------------------------------ */

const TEMPLATES = {
  booking_confirmation: ({ orgName, brand, eventNumber, eventType, eventDate, hallName, totalAmount, currency = 'INR' }) => ({
    subject: `Booking confirmed — ${eventNumber}`,
    body: [
      `*${brand || orgName}* — Booking Confirmed ✅`,
      ``,
      `Dear {{customerName}},`,
      ``,
      `Your booking is confirmed:`,
      `• Event: ${eventType}`,
      `• Date: ${eventDate}`,
      `• Hall: ${hallName}`,
      `• Ref: ${eventNumber}`,
      `• Total: ₹${totalAmount} ${currency}`,
      ``,
      `Thank you for choosing ${orgName}.`,
    ].join('\n'),
  }),

  payment_reminder: ({ orgName, eventNumber, amount, dueDate }) => ({
    subject: `Payment reminder — ${eventNumber}`,
    body: [
      `*${orgName}* — Payment Reminder`,
      ``,
      `This is a friendly reminder that ₹${amount} is due on ${dueDate} for booking ${eventNumber}.`,
      ``,
      `Please ignore if already paid.`,
    ].join('\n'),
  }),

  payment_received: ({ orgName, eventNumber, amount, method }) => ({
    subject: `Payment received — ${eventNumber}`,
    body: [
      `*${orgName}* — Payment Received`,
      ``,
      `We have received ₹${amount} via ${method} for booking ${eventNumber}. Thank you!`,
    ].join('\n'),
  }),

  lead_followup: ({ orgName, leadName }) => ({
    subject: `Follow-up reminder`,
    body: [
      `*${orgName}* — Follow-up`,
      ``,
      `Reminder to follow up with ${leadName}.`,
    ].join('\n'),
  }),

  quotation_sent: ({ orgName, quoteNumber, totalAmount, validUntil }) => ({
    subject: `Quotation ${quoteNumber}`,
    body: [
      `*${orgName}* — Quotation`,
      ``,
      `Quotation ${quoteNumber} for ₹${totalAmount} is ready. Valid until ${validUntil}.`,
    ].join('\n'),
  }),
};

export function renderTemplate(name, vars) {
  const t = TEMPLATES[name];
  if (!t) throw new Error(`Unknown template: ${name}`);
  return t(vars);
}

/* ------------------------------------------------------------------
   Send a notification — always persists to DB.
   In simulation mode, status -> 'sent' immediately.
   In live mode, calls the Interakt HTTP API.
   ------------------------------------------------------------------ */

export async function sendNotification({
  organizationId,
  channel = 'whatsapp',
  template,
  recipient,                // phone number or email
  vars = {},
  eventId = null,
  leadId = null,
  paymentId = null,
}) {
  if (!organizationId) throw new Error('organizationId required');
  if (!recipient) throw new Error('recipient required');
  if (!template) throw new Error('template required');

  const rendered = renderTemplate(template, { ...vars, orgName: vars.orgName || config.WHATSAPP_BRAND, brand: vars.brand || config.WHATSAPP_BRAND });

  // Persist the row first, so even if the network call fails, we have an audit trail.
  const r = await query(
    `INSERT INTO notifications
       (organization_id, channel, driver, recipient, template, payload, body, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'queued')
     RETURNING *`,
    [organizationId, channel, config.WHATSAPP_DRIVER, recipient, template, JSON.stringify(vars), rendered.body]
  );
  const notif = r.rows[0];

  // Dispatch
  if (channel !== 'whatsapp' || config.WHATSAPP_DRIVER === 'simulation') {
    // Simulation: mark sent immediately, no external call.
    await query(
      `UPDATE notifications SET status='sent', sent_at=now() WHERE id=$1`,
      [notif.id]
    );
    return { ...notif, status: 'sent', sent_at: new Date().toISOString(), simulated: true };
  }

  // Live mode: dispatch to the configured provider
  try {
    const providerId = await dispatchToProvider({ recipient, body: rendered.body, channel });
    await query(
      `UPDATE notifications SET status='sent', sent_at=now(), provider_id=$2 WHERE id=$1`,
      [notif.id, providerId]
    );
    return { ...notif, status: 'sent', provider_id: providerId };
  } catch (e) {
    await query(
      `UPDATE notifications SET status='failed', error_message=$2 WHERE id=$1`,
      [notif.id, e.message]
    );
    return { ...notif, status: 'failed', error_message: e.message };
  }
}

/* ------------------------------------------------------------------
   Provider dispatch (interakt / twilio / email)
   ------------------------------------------------------------------ */

async function dispatchToProvider({ recipient, body, channel }) {
  if (channel === 'whatsapp' && config.WHATSAPP_DRIVER === 'interakt') {
    const res = await fetch(`${config.INTERAKT_BASE_URL}/messages/send-template`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${config.INTERAKT_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        countryCode: '+91',
        phoneNumber: recipient.replace(/\D/g, '').slice(-10),
        callbackData: 'banquet-app',
        type: 'Template',
        template: {
          name: 'banquet_default',
          languageCode: 'en',
          bodyValues: [body],
        },
      }),
    });
    if (!res.ok) throw new Error(`Interakt HTTP ${res.status}: ${await res.text()}`);
    const j = await res.json().catch(() => ({}));
    return j.id || j.messageId || j.request_id || `local-${uuid()}`;
  }
  // Future: twilio, email, etc.
  throw new Error(`Channel/driver combo not implemented: ${channel}/${config.WHATSAPP_DRIVER}`);
}
