import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { get, run, transaction } from '../db.js';
import { auth, signToken, validate, ah } from '../middleware.js';
import { notify } from '../services/gamification.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: Number(process.env.AUTH_RATE_LIMIT || 50), standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts — try again in a few minutes' } });

const password = z.string().min(8, 'must be at least 8 characters').max(128)
  .regex(/[A-Za-z]/, 'must contain a letter').regex(/[0-9]/, 'must contain a number');
const email = z.string().trim().toLowerCase().email('must be a valid email').max(160);

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

r.post('/register', limiter, validate(z.object({ name: z.string().trim().min(2).max(80), email, password })), ah(async (req, res) => {
  const { name, email: em, password: pw } = req.body;
  if (await get('SELECT id FROM users WHERE email = ?', [em])) return res.status(409).json({ error: 'An account with this email already exists' });
  const hash = await bcrypt.hash(pw, 10);
  const id = await transaction(async () => {
    const x = await run('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name, em, hash]);
    await run('INSERT INTO profiles (user_id) VALUES (?)', [x.lastInsertRowid]);
    return x.lastInsertRowid;
  });
  await notify(id, 'Welcome to PrepAI! 👋', 'Complete your profile and pick a target role to get personalised recommendations.', '/profile');
  const user = await get('SELECT * FROM users WHERE id = ?', [id]);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

r.post('/login', limiter, validate(z.object({ email, password: z.string().min(1).max(128) })), ah(async (req, res) => {
  const user = await get('SELECT * FROM users WHERE email = ?', [req.body.email]);
  const ok = user && (await bcrypt.compare(req.body.password, user.password_hash));
  if (!ok) return res.status(401).json({ error: 'Invalid email or password' });
  if (!user.is_active) return res.status(403).json({ error: 'This account has been deactivated. Contact the administrator.' });
  res.json({ token: signToken(user), user: publicUser(user) });
}));

r.get('/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

// Password reset. Email delivery is not configured in this project, so in development the reset link is
// returned in the response (DEV_SHOW_RESET_LINK=true, the default outside production) and logged to the console.
r.post('/forgot-password', limiter, validate(z.object({ email })), ah(async (req, res) => {
  const user = await get('SELECT id, email FROM users WHERE email = ? AND is_active = 1', [req.body.email]);
  const generic = { message: 'If an account exists for this email, a password reset link has been generated.' };
  if (!user) return res.json(generic);
  const token = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  await run('UPDATE users SET reset_token_hash = ?, reset_expires = ? WHERE id = ?', [hash, expires, user.id]);
  const link = `${process.env.APP_URL || 'http://localhost:5173'}/reset-password?token=${token}`;
  const showLink = process.env.DEV_SHOW_RESET_LINK ? process.env.DEV_SHOW_RESET_LINK === 'true' : process.env.NODE_ENV !== 'production';
  if (showLink) console.log(`[auth] password reset link for ${user.email}: ${link}`);
  res.json({ ...generic, ...(showLink ? { devResetLink: link, note: 'Email delivery is not configured; the link is shown because the server is in development mode.' } : {}) });
}));

r.post('/reset-password', limiter, validate(z.object({ token: z.string().length(64), password })), ah(async (req, res) => {
  const hash = crypto.createHash('sha256').update(req.body.token).digest('hex');
  const user = await get('SELECT id, reset_expires FROM users WHERE reset_token_hash = ?', [hash]);
  if (!user || !user.reset_expires || new Date(user.reset_expires) < new Date()) return res.status(400).json({ error: 'Reset link is invalid or has expired' });
  await run('UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_expires = NULL WHERE id = ?', [await bcrypt.hash(req.body.password, 10), user.id]);
  res.json({ message: 'Password updated. You can now log in.' });
}));

r.post('/change-password', auth, validate(z.object({ currentPassword: z.string().min(1), newPassword: password })), ah(async (req, res) => {
  const u = await get('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(req.body.currentPassword, u.password_hash))) return res.status(400).json({ error: 'Current password is incorrect' });
  await run('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(req.body.newPassword, 10), req.user.id]);
  res.json({ message: 'Password changed' });
}));

export default r;
