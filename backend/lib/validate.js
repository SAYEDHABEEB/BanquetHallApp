// lib/validate.js — zod-based request body / query validation + error helper
import { ZodError } from 'zod';

export function validate(schema, source = 'body') {
  return (req, res, next) => {
    try {
      const data = source === 'query' ? req.query : source === 'params' ? req.params : req.body;
      const parsed = schema.parse(data);
      if (source === 'query') req.validatedQuery = parsed;
      else if (source === 'params') req.validatedParams = parsed;
      else req.body = parsed;
      next();
    } catch (e) {
      if (e instanceof ZodError) {
        return res.status(400).json({
          error: 'Validation failed',
          issues: e.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        });
      }
      next(e);
    }
  };
}

export class HttpError extends Error {
  constructor(status, message, meta) {
    super(message);
    this.status = status;
    this.meta = meta;
  }
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export function notFound(req, res) {
  res.status(404).json({ error: `Not found: ${req.method} ${req.path}` });
}

export function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...(err.meta || {}) });
  }
  console.error('[error]', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
}

/** Quick pagination parser for ?limit=&offset= */
export function pagination(query) {
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 25, 1), 200);
  const offset = Math.max(parseInt(query.offset, 10) || 0, 0);
  return { limit, offset };
}
