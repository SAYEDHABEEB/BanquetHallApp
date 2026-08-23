// services/uploads.js — file upload service with swappable driver (local / s3)
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuid } from 'uuid';
import { config } from '../lib/config.js';
import { query } from '../db/pool.js';

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

/* ----- Local-disk storage (development / small deployments) ----- */

const localStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.resolve(config.UPLOAD_LOCAL_DIR);
    const sub = path.join(dir, req.user.organizationId);
    ensureDir(sub);
    cb(null, sub);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10) || '';
    cb(null, `${Date.now()}-${uuid()}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  // Allow common document and image types
  const ok = [
    'application/pdf',
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ].includes(file.mimetype);
  if (!ok) return cb(new Error(`Unsupported file type: ${file.mimetype}`));
  cb(null, true);
};

export const upload = multer({
  storage: config.UPLOAD_DRIVER === 'local' ? localStorage : localStorage, // s3 driver would replace this
  fileFilter,
  limits: { fileSize: config.UPLOAD_MAX_BYTES },
});

/* ----- Persist file metadata to DB ----- */

export async function recordFile(req, file, { category, eventId, leadId, clientId, quotationId, expenseId, paymentId } = {}) {
  const r = await query(
    `INSERT INTO files
       (organization_id, category, original_name, stored_name, mime_type, size_bytes,
        storage_driver, event_id, lead_id, client_id, quotation_id, expense_id, payment_id, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     RETURNING *`,
    [
      req.user.organizationId,
      category || 'other',
      file.originalname,
      file.path,
      file.mimetype,
      file.size,
      config.UPLOAD_DRIVER,
      eventId || null, leadId || null, clientId || null,
      quotationId || null, expenseId || null, paymentId || null,
      req.user.id,
    ]
  );
  return r.rows[0];
}

/* ----- Stream a file back to the client (for download / preview) ----- */

export async function readFile(fileRow) {
  if (fileRow.storage_driver === 'local') {
    return fs.createReadStream(fileRow.stored_name);
  }
  // For s3, this would return a signed URL or a stream from S3.
  throw new Error(`Storage driver not implemented in this build: ${fileRow.storage_driver}`);
}
