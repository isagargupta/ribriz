import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { db } from './db.js';

const SECRET = process.env.JWT_SECRET || (() => {
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET must be set in production');
  return 'dev-only-secret-change-me';
})();
const COOKIE = 'rm_token';

export function issueSession(res, user) {
  const token = jwt.sign({ sub: user.id, v: user.token_version || 0 }, SECRET, { expiresIn: '7d' });
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 864e5,
  });
}
export function clearSession(res) { res.clearCookie(COOKIE); }

export const publicUser = (u) => u && ({ id: u.id, email: u.email, name: u.name, role: u.role, phone: u.phone, nationality: u.nationality, country_of_residence: u.country_of_residence, email_notifications: !!u.email_notifications, job_title: u.job_title || null, created_at: u.created_at });
export const isStaff = (u) => !!u && (u.role === 'staff' || u.role === 'admin');

/** Attaches req.user when a valid session cookie is present. */
export function loadUser(req, _res, next) {
  const t = req.cookies?.[COOKIE];
  if (t) {
    try {
      const { sub, v } = jwt.verify(t, SECRET);
      const u = db.prepare('SELECT * FROM users WHERE id = ?').get(sub);
      // A password change bumps token_version, which signs out every older session.
      req.user = u && u.active !== 0 && (v || 0) === u.token_version ? u : null;
    } catch { req.user = null; }
  }
  next();
}
export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  next();
}
export function requireStaff(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  if (!isStaff(req.user)) return res.status(403).json({ error: 'Team members only.' });
  next();
}
export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admins only.' });
  next();
}

/** Tiny in-memory rate limiter (per IP + key). */
const hits = new Map();
export function rateLimit(key, max, windowMs) {
  return (req, res, next) => {
    const k = `${key}:${req.ip}`;
    const now = Date.now();
    const arr = (hits.get(k) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    arr.push(now);
    hits.set(k, arr);
    next();
  };
}

export const randomRef = (prefix) => `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
