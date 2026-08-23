// lib/config.js — load and validate env config
import 'dotenv/config';

function str(name, defaultValue) {
  const v = process.env[name];
  return v == null || v === '' ? defaultValue : v;
}
function bool(name, defaultValue) {
  const v = process.env[name];
  if (v == null) return defaultValue;
  return v === '1' || v.toLowerCase() === 'true' || v.toLowerCase() === 'yes';
}
function num(name, defaultValue) {
  const v = process.env[name];
  if (v == null || v === '') return defaultValue;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`Env ${name} must be a number, got: ${v}`);
  return n;
}

function required(name) {
  const v = process.env[name];
  if (v == null || v === '') throw new Error(`Missing required env: ${name}`);
  return v;
}

export const config = {
  NODE_ENV: str('NODE_ENV', 'development'),
  PORT: num('PORT', 4000),
  HOST: str('HOST', '0.0.0.0'),
  CORS_ORIGIN: str('CORS_ORIGIN', '*'),

  DATABASE_URL: required('DATABASE_URL'),
  DATABASE_SSL: bool('DATABASE_SSL', false),

  JWT_SECRET: required('JWT_SECRET'),
  JWT_EXPIRES_IN: str('JWT_EXPIRES_IN', '7d'),

  UPLOAD_DRIVER: str('UPLOAD_DRIVER', 'local'),
  UPLOAD_LOCAL_DIR: str('UPLOAD_LOCAL_DIR', './uploads'),
  UPLOAD_MAX_BYTES: num('UPLOAD_MAX_BYTES', 10 * 1024 * 1024),

  WHATSAPP_DRIVER: str('WHATSAPP_DRIVER', 'simulation'),
  WHATSAPP_FROM: str('WHATSAPP_FROM', '+91-9999999999'),
  WHATSAPP_BRAND: str('WHATSAPP_BRAND', 'Banquet Hall'),
  INTERAKT_API_KEY: str('INTERAKT_API_KEY', ''),
  INTERAKT_BASE_URL: str('INTERAKT_BASE_URL', 'https://api.interakt.ai/v1'),
};
