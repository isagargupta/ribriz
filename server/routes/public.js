import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db, parseProgram } from '../db.js';
import { issueSession, clearSession, publicUser, requireAuth, rateLimit } from '../auth.js';
import { h, str, email, int, bad, notFound, STATUSES } from '../util.js';
import { ROUTE_TYPES } from '../data/programs.js';
import { assess } from '../eligibility.js';
import crypto from 'node:crypto';
import { notify } from '../notify.js';
import { APP_URL } from '../email.js';

const r = Router();

// ── Auth ───────────────────────────────────────────────
r.post('/auth/register', rateLimit('register', 10, 15 * 60e3), h((req, res) => {
  const name = str(req.body.name, { field: 'Name', required: true, min: 2, max: 100 });
  const em = email(req.body.email);
  const password = String(req.body.password || '');
  if (password.length < 8) throw bad('Password must be at least 8 characters.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(em)) throw bad('An account with this email already exists. Try signing in.');
  const info = db.prepare('INSERT INTO users (email, password_hash, name, nationality, phone) VALUES (?,?,?,?,?)')
    .run(em, bcrypt.hashSync(password, 10), name, str(req.body.nationality, { field: 'Nationality', max: 80 }), str(req.body.phone, { field: 'Phone', max: 40 }));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  // Attach any anonymous assessment made with this email
  db.prepare('UPDATE assessments SET user_id = ? WHERE user_id IS NULL AND email = ?').run(user.id, em);
  issueSession(res, user);
  notify.welcome(user);
  res.status(201).json({ user: publicUser(user) });
}));

r.post('/auth/login', rateLimit('login', 20, 15 * 60e3), h((req, res) => {
  const em = email(req.body.email);
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(em);
  if (!user || !bcrypt.compareSync(String(req.body.password || ''), user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  if (user.active === 0) return res.status(403).json({ error: 'This account has been deactivated. Please contact your administrator.' });
  issueSession(res, user);
  res.json({ user: publicUser(user) });
}));

r.post('/auth/logout', (req, res) => { clearSession(res); res.json({ ok: true }); });
r.get('/auth/me', (req, res) => res.json({ user: publicUser(req.user) || null }));

r.patch('/auth/me', requireAuth, h((req, res) => {
  const b = req.body;
  db.prepare('UPDATE users SET name = ?, phone = ?, nationality = ?, country_of_residence = ? WHERE id = ?').run(
    str(b.name, { field: 'Name', required: true, min: 2, max: 100 }),
    str(b.phone, { field: 'Phone', max: 40 }),
    str(b.nationality, { field: 'Nationality', max: 80 }),
    str(b.country_of_residence, { field: 'Country of residence', max: 80 }),
    req.user.id,
  );
  if (b.email_notifications !== undefined) db.prepare('UPDATE users SET email_notifications = ? WHERE id = ?').run(b.email_notifications ? 1 : 0, req.user.id);
  if (b.newPassword) {
    if (!bcrypt.compareSync(String(b.currentPassword || ''), req.user.password_hash)) throw bad('Current password is incorrect.');
    if (String(b.newPassword).length < 8) throw bad('New password must be at least 8 characters.');
    db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(bcrypt.hashSync(String(b.newPassword), 10), req.user.id);
    issueSession(res, db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)); // keep this session
  }
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
}));

// ── Password reset ─────────────────────────────────────
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

r.post('/auth/forgot', rateLimit('forgot', 5, 15 * 60e3), h((req, res) => {
  const em = email(req.body.email);
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(em);
  if (user) {
    const token = crypto.randomBytes(32).toString('base64url');
    db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL").run(user.id);
    db.prepare("INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?,?, datetime('now','+1 hour'))").run(user.id, sha(token));
    notify.passwordReset(user, `${APP_URL}/reset-password?token=${token}`);
  }
  // Same response either way, so the endpoint can't be used to discover accounts.
  res.json({ ok: true });
}));

r.post('/auth/reset', rateLimit('reset', 10, 15 * 60e3), h((req, res) => {
  const token = String(req.body.token || '');
  const password = String(req.body.password || '');
  if (password.length < 8) throw bad('Password must be at least 8 characters.');
  const row = db.prepare("SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > datetime('now')").get(sha(token));
  if (!row) throw bad('This reset link is invalid or has expired. Please request a new one.');
  db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE id = ?").run(row.id);
  db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(bcrypt.hashSync(password, 10), row.user_id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(row.user_id);
  if (user.active === 0) throw bad('This account has been deactivated.');
  issueSession(res, user);
  res.json({ user: publicUser(user) });
}));

// ── Catalogue ──────────────────────────────────────────
r.get('/meta', (req, res) => res.json({ routeTypes: ROUTE_TYPES, statuses: STATUSES }));

r.get('/programs', h((req, res) => {
  const where = ['active = 1'];
  const args = [];
  if (req.query.type) { where.push('route_type = ?'); args.push(String(req.query.type)); }
  if (req.query.country) { where.push('country_code = ?'); args.push(String(req.query.country).toUpperCase()); }
  if (req.query.q) {
    where.push('(name LIKE ? OR country LIKE ? OR summary LIKE ?)');
    const q = `%${String(req.query.q).slice(0, 60)}%`;
    args.push(q, q, q);
  }
  const rows = db.prepare(`SELECT * FROM programs WHERE ${where.join(' AND ')} ORDER BY featured DESC, sort, name`).all(...args);
  res.json({ programs: rows.map(parseProgram) });
}));

r.get('/programs/:slug', h((req, res) => {
  const p = db.prepare('SELECT * FROM programs WHERE slug = ? AND active = 1').get(req.params.slug);
  if (!p) throw notFound('Program not found.');
  // Same route type in other countries first, then other routes in the same country.
  const related = db.prepare(`SELECT slug, name, flag, country_code, country, route_type, summary, status, duration, processing_time, min_monthly_income_eur, min_investment_eur
    FROM programs WHERE active = 1 AND id != ? AND (country_code = ? OR route_type = ?)
    ORDER BY (route_type = ? AND country_code != ?) DESC, status = 'closed', featured DESC, sort LIMIT 4`)
    .all(p.id, p.country_code, p.route_type, p.route_type, p.country_code);
  res.json({ program: parseProgram(p), related });
}));

// ── Eligibility assessment ─────────────────────────────
r.post('/assessment', rateLimit('assess', 60, 15 * 60e3), h((req, res) => {
  const b = req.body || {};
  const WORK = ['remote_employee', 'freelancer', 'business_owner', 'founder', 'investor', 'passive', 'skilled_offer'];
  if (!WORK.includes(b.workType)) throw bad('Please choose how you earn your income.');
  const answers = {
    citizenship: b.citizenship === 'eu' ? 'eu' : 'non_eu',
    workType: b.workType,
    monthlyIncome: int(b.monthlyIncome, { field: 'Monthly income', max: 1e7, def: 0 }),
    savings: int(b.savings, { field: 'Savings', max: 1e10, def: 0 }),
    capital: int(b.capital, { field: 'Investable capital', max: 1e10, def: 0 }),
    hasDegree: !!b.hasDegree,
    yearsExperience: int(b.yearsExperience, { field: 'Years of experience', max: 60, def: 0 }),
    dependents: int(b.dependents, { field: 'Dependents', max: 10, def: 0 }),
    countries: Array.isArray(b.countries) ? b.countries.filter((c) => /^[A-Z]{2}$/.test(c)).slice(0, 12) : [],
    goals: Array.isArray(b.goals) ? b.goals.filter((g) => ['pr', 'low_presence', 'low_tax', 'fast'].includes(g)) : [],
  };
  const programs = db.prepare('SELECT * FROM programs WHERE active = 1').all().map(parseProgram);
  const result = assess(programs, answers);
  const slim = (x) => ({ ...x, program: { slug: x.program.slug, name: x.program.name, flag: x.program.flag, country_code: x.program.country_code, country: x.program.country, route_type: x.program.route_type, summary: x.program.summary, processing_time: x.program.processing_time, duration: x.program.duration, path_to_pr: x.program.path_to_pr } });
  const out = { euCitizen: result.euCitizen, eligible: result.eligible.map(slim), nearMisses: result.nearMisses.map(slim) };
  const em = b.email ? email(b.email) : req.user?.email || null;
  const info = db.prepare('INSERT INTO assessments (user_id, email, answers, top_matches) VALUES (?,?,?,?)')
    .run(req.user?.id || null, em, JSON.stringify(answers), JSON.stringify(out.eligible.slice(0, 3).map((x) => ({ slug: x.program.slug, score: x.score }))));
  res.json({ id: Number(info.lastInsertRowid), ...out });
}));

// ── Leads / consultation requests ──────────────────────
r.post('/leads', rateLimit('leads', 8, 15 * 60e3), h((req, res) => {
  const b = req.body || {};
  if (b.website) return res.status(201).json({ ok: true }); // honeypot
  const leadId = db.prepare('INSERT INTO leads (name, email, phone, nationality, interest, message, preferred_date, source) VALUES (?,?,?,?,?,?,?,?)').run(
    str(b.name, { field: 'Name', required: true, min: 2, max: 100 }),
    email(b.email),
    str(b.phone, { field: 'Phone', max: 40 }),
    str(b.nationality, { field: 'Nationality', max: 80 }),
    str(b.interest, { field: 'Interest', max: 120 }),
    str(b.message, { field: 'Message', required: true, min: 10, max: 4000 }),
    str(b.preferred_date, { field: 'Preferred date', max: 40 }),
    b.source === 'consultation' ? 'consultation' : 'contact',
  ).lastInsertRowid;
  notify.newLead(db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId));
  res.status(201).json({ ok: true });
}));

export default r;
