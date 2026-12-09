import jwt from 'jsonwebtoken';
import { get } from './db.js';

export function jwtSecret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET (min 16 chars) must be set in production');
    return 'dev-only-insecure-secret-change-me';
  }
  return s;
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, jwtSecret(), { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
}

export async function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  let payload;
  try {
    payload = jwt.verify(token, jwtSecret());
  } catch {
    return res.status(401).json({ error: 'Session expired — please log in again' });
  }
  let user;
  try {
    user = await get('SELECT id, name, email, role, is_active FROM users WHERE id = ?', [payload.sub]);
  } catch (e) {
    return next(e); // database failure → 500 via errorHandler, not a misleading "session expired"
  }
  if (!user || !user.is_active) return res.status(401).json({ error: 'Account not found or deactivated' });
  req.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Administrator access required' });
  next();
}

/** Validate req.body / req.query with a zod schema; replaces it with the parsed value. */
export const validate = (schema, where = 'body') => (req, res, next) => {
  const r = schema.safeParse(req[where] ?? {});
  if (!r.success) {
    const i = r.error.issues[0];
    return res.status(400).json({ error: `${i.path.join('.') || 'input'}: ${i.message}`, issues: r.error.issues.map((x) => ({ path: x.path.join('.'), message: x.message })) });
  }
  if (where === 'query') req.validQuery = r.data; else req[where] = r.data;
  next();
};

export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function errorHandler(err, req, res, _next) {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  if (status >= 500) console.error(`[error] ${req.method} ${req.path}:`, err.message);
  const message = status >= 500 && process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message;
  res.status(status).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 5 MB)' : message });
}
