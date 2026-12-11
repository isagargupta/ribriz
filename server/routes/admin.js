import { Router } from 'express';
import { db, parseProgram } from '../db.js';
import { requireAdmin } from '../auth.js';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { h, str, int, bad, notFound, email as cleanEmail, statusLabel } from '../util.js';
import { APP_URL } from '../email.js';
import { ROUTE_TYPES } from '../data/programs.js';
import { notify } from '../notify.js';
import { emailMode, retryEmail } from '../email.js';

const r = Router();
r.use(requireAdmin);

r.get('/stats', h((req, res) => {
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const byStatus = db.prepare('SELECT status, COUNT(*) n FROM applications GROUP BY status').all();
  const byProgram = db.prepare(`SELECT p.name, p.flag, p.country_code, COUNT(*) n FROM applications a JOIN programs p ON p.id = a.program_id GROUP BY p.id ORDER BY n DESC LIMIT 6`).all();
  const monthly = db.prepare(`SELECT strftime('%Y-%m', created_at) month, COUNT(*) n FROM applications WHERE created_at >= date('now','-11 months','start of month') GROUP BY month ORDER BY month`).all();
  res.json({
    activeCases: one("SELECT COUNT(*) n FROM applications WHERE status NOT IN ('approved','rejected','withdrawn')").n,
    approved: one("SELECT COUNT(*) n FROM applications WHERE status = 'approved'").n,
    decided: one("SELECT COUNT(*) n FROM applications WHERE status IN ('approved','rejected')").n,
    clients: one("SELECT COUNT(*) n FROM users WHERE role = 'client'").n,
    newLeads: one("SELECT COUNT(*) n FROM leads WHERE status = 'new'").n,
    docsToReview: one("SELECT COUNT(*) n FROM documents WHERE status = 'uploaded'").n,
    unreadMessages: one(`SELECT COUNT(*) n FROM messages m JOIN applications a ON a.id = m.application_id WHERE m.sender_id = a.user_id AND m.read_at IS NULL`).n,
    assessments30d: one("SELECT COUNT(*) n FROM assessments WHERE created_at >= datetime('now','-30 days')").n,
    byStatus: byStatus.map((s) => ({ ...s, label: statusLabel(s.status) })),
    byProgram, monthly,
    emailMode: emailMode(),
    emailsFailed: one("SELECT COUNT(*) n FROM emails WHERE status = 'failed'").n,
  });
}));

// ── Leads ──────────────────────────────────────────────
r.get('/leads', h((req, res) => {
  const st = req.query.status;
  const rows = st ? db.prepare('SELECT l.*, o.name owner_name FROM leads l LEFT JOIN users o ON o.id = l.assigned_to WHERE l.status = ? ORDER BY l.created_at DESC').all(String(st))
    : db.prepare('SELECT l.*, o.name owner_name FROM leads l LEFT JOIN users o ON o.id = l.assigned_to ORDER BY l.created_at DESC LIMIT 500').all();
  res.json({ leads: rows });
}));
r.patch('/leads/:id', h((req, res) => {
  if (!['new', 'contacted', 'converted', 'closed'].includes(req.body.status)) throw bad('Invalid status.');
  const info = db.prepare('UPDATE leads SET status = ? WHERE id = ?').run(req.body.status, Number(req.params.id));
  if (!info.changes) throw notFound();
  res.json({ ok: true });
}));

// ── Team (employee accounts) ───────────────────────────
const OPEN = "status NOT IN ('approved','rejected','withdrawn')";
const teamRow = (where, args) => db.prepare(`SELECT u.id, u.name, u.email, u.role, u.job_title, u.phone, u.active, u.created_at,
    (SELECT COUNT(*) FROM applications a WHERE a.assigned_to = u.id AND a.${OPEN}) open_cases,
    (SELECT COUNT(*) FROM tasks t WHERE t.assigned_to = u.id AND t.done_at IS NULL) open_tasks,
    (SELECT MAX(created_at) FROM password_resets p WHERE p.user_id = u.id AND p.used_at IS NULL AND p.expires_at > datetime('now')) invite_pending
  FROM users u WHERE u.role IN ('staff','admin') AND ${where} ORDER BY u.active DESC, u.name`).all(...args);

/** Creates a one-use link valid for 7 days that lets the employee choose their password. */
function invite(user, by) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL").run(user.id);
  db.prepare("INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?,?, datetime('now','+7 days'))")
    .run(user.id, crypto.createHash('sha256').update(token).digest('hex'));
  const url = `${APP_URL}/reset-password?token=${token}&invite=1`;
  notify.staffInvite(user, url, by);
  return url;
}
const ROLES = ['staff', 'admin'];

r.get('/team', h((req, res) => res.json({ team: teamRow('1=1', []) })));

r.post('/team', h((req, res) => {
  const b = req.body || {};
  const name = str(b.name, { field: 'Name', required: true, min: 2, max: 100 });
  const em = cleanEmail(b.email);
  const role = ROLES.includes(b.role) ? b.role : 'staff';
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(em)) throw bad('Someone already has an account with this email.');
  // The random password is never shown to anyone: the employee sets their own from the invite link.
  const id = Number(db.prepare('INSERT INTO users (email, password_hash, name, role, job_title, phone) VALUES (?,?,?,?,?,?)').run(
    em, bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10), name, role,
    str(b.job_title, { field: 'Job title', max: 80 }), str(b.phone, { field: 'Phone', max: 40 }),
  ).lastInsertRowid);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  const inviteUrl = invite(user, req.user);
  res.status(201).json({ member: teamRow('u.id = ?', [id])[0], inviteUrl });
}));

r.post('/team/:id/invite', h((req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE id = ? AND role IN ('staff','admin') AND active = 1").get(Number(req.params.id));
  if (!user) throw notFound();
  res.json({ inviteUrl: invite(user, req.user) });
}));

r.patch('/team/:id', h((req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id = ? AND role IN ('staff','admin')").get(Number(req.params.id));
  if (!u) throw notFound();
  const b = req.body || {};
  const self = u.id === req.user.id;
  const otherAdmins = () => db.prepare("SELECT COUNT(*) n FROM users WHERE role = 'admin' AND active = 1 AND id != ?").get(u.id).n;
  if (b.name !== undefined) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(str(b.name, { field: 'Name', required: true, min: 2, max: 100 }), u.id);
  if (b.job_title !== undefined) db.prepare('UPDATE users SET job_title = ? WHERE id = ?').run(str(b.job_title, { field: 'Job title', max: 80 }), u.id);
  if (b.role !== undefined && b.role !== u.role) {
    if (!ROLES.includes(b.role)) throw bad('Unknown role.');
    if (self) throw bad('You can’t change your own role.');
    if (u.role === 'admin' && !otherAdmins()) throw bad('There must be at least one active admin.');
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(b.role, u.id);
  }
  if (b.reassign_to) {
    const to = db.prepare("SELECT id, name FROM users WHERE id = ? AND role IN ('staff','admin') AND active = 1").get(Number(b.reassign_to));
    if (!to || to.id === u.id) throw bad('Choose another active team member.');
    const cases = db.prepare(`SELECT id FROM applications WHERE assigned_to = ? AND ${OPEN}`).all(u.id);
    for (const c of cases) {
      db.prepare('UPDATE applications SET assigned_to = ? WHERE id = ?').run(to.id, c.id);
      db.prepare('INSERT INTO application_events (application_id, actor_id, type, message, internal) VALUES (?,?,?,?,1)').run(c.id, req.user.id, 'assign', `Case moved from ${u.name} to ${to.name}`);
    }
    db.prepare('UPDATE tasks SET assigned_to = ? WHERE assigned_to = ? AND done_at IS NULL').run(to.id, u.id);
    db.prepare("UPDATE leads SET assigned_to = ? WHERE assigned_to = ? AND status IN ('new','contacted')").run(to.id, u.id);
  }
  if (b.active !== undefined && !!b.active !== !!u.active) {
    if (self) throw bad('You can’t deactivate your own account.');
    if (!b.active) {
      if (u.role === 'admin' && !otherAdmins()) throw bad('There must be at least one active admin.');
      const open = db.prepare(`SELECT COUNT(*) n FROM applications WHERE assigned_to = ? AND ${OPEN}`).get(u.id).n;
      if (open) throw bad(`Move ${u.name}’s ${open} open case${open > 1 ? 's' : ''} to a colleague first.`);
      // Signs them out everywhere and cancels any outstanding invite link.
      db.prepare('UPDATE users SET active = 0, token_version = token_version + 1 WHERE id = ?').run(u.id);
      db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL").run(u.id);
    } else db.prepare('UPDATE users SET active = 1 WHERE id = ?').run(u.id);
  }
  res.json({ member: teamRow('u.id = ?', [u.id])[0] });
}));

// ── Clients & assessments ─────────────────────────────
r.get('/clients', h((req, res) => {
  const rows = db.prepare(`SELECT u.id, u.name, u.email, u.phone, u.nationality, u.created_at,
      (SELECT COUNT(*) FROM applications a WHERE a.user_id = u.id) applications
    FROM users u WHERE u.role = 'client' ORDER BY u.created_at DESC`).all();
  res.json({ clients: rows });
}));
r.get('/assessments', h((req, res) => {
  const rows = db.prepare(`SELECT s.*, u.name user_name FROM assessments s LEFT JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC LIMIT 200`).all();
  res.json({ assessments: rows.map((x) => ({ ...x, answers: JSON.parse(x.answers), top_matches: JSON.parse(x.top_matches) })) });
}));

// ── Email outbox ───────────────────────────────────────
r.get('/emails', h((req, res) => {
  const where = req.query.status ? 'WHERE status = ?' : '';
  const args = req.query.status ? [String(req.query.status)] : [];
  const rows = db.prepare(`SELECT id, to_email, kind, subject, status, error, created_at, sent_at, application_id FROM emails ${where} ORDER BY id DESC LIMIT 300`).all(...args);
  res.json({ emails: rows, mode: emailMode() });
}));
r.get('/emails/:id', h((req, res) => {
  const e = db.prepare('SELECT * FROM emails WHERE id = ?').get(Number(req.params.id));
  if (!e) throw notFound();
  res.json({ email: e });
}));
r.post('/emails/:id/retry', h((req, res) => {
  retryEmail(Number(req.params.id));
  res.json({ ok: true });
}));

// ── Programs CMS ───────────────────────────────────────
const EDITABLE = ['name', 'country', 'country_code', 'flag', 'route_type', 'summary', 'income_requirement', 'min_monthly_income_eur', 'min_investment_eur', 'duration', 'renewal', 'path_to_pr', 'processing_time', 'gov_fee', 'presence', 'tax_note', 'caveats', 'official_url', 'status', 'featured', 'active', 'family_allowed', 'sort', 'highlights', 'requirements', 'documents', 'eligibility'];

function cleanProgram(b) {
  const out = {};
  for (const k of EDITABLE) {
    if (b[k] === undefined) continue;
    let v = b[k];
    if (['highlights', 'requirements', 'documents', 'eligibility'].includes(k)) {
      if (typeof v === 'string') { try { v = JSON.parse(v); } catch { throw bad(`${k} must be valid JSON.`); } }
      v = JSON.stringify(v);
    } else if (['featured', 'active', 'family_allowed'].includes(k)) v = v ? 1 : 0;
    else if (['min_monthly_income_eur', 'min_investment_eur', 'sort'].includes(k)) v = int(v, { field: k, max: 1e9 });
    else v = str(v, { field: k, max: 4000 });
    out[k] = v;
  }
  if (out.route_type && !ROUTE_TYPES[out.route_type]) throw bad('Unknown route type.');
  if (out.status && !['open', 'closed', 'limited'].includes(out.status)) throw bad('Invalid program status.');
  return out;
}

r.get('/programs', h((req, res) => {
  res.json({ programs: db.prepare('SELECT * FROM programs ORDER BY route_type, sort, name').all().map(parseProgram) });
}));
r.post('/programs', h((req, res) => {
  const v = cleanProgram(req.body || {});
  for (const k of ['name', 'country', 'country_code', 'flag', 'route_type', 'summary']) if (!v[k]) throw bad(`${k} is required.`);
  const slug = (str(req.body.slug, { field: 'slug', max: 80 }) || `${v.country}-${v.name}`).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (db.prepare('SELECT 1 FROM programs WHERE slug = ?').get(slug)) throw bad('A program with this slug already exists.');
  const keys = ['slug', ...Object.keys(v)];
  const info = db.prepare(`INSERT INTO programs (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(slug, ...Object.values(v));
  res.status(201).json({ program: parseProgram(db.prepare('SELECT * FROM programs WHERE id = ?').get(info.lastInsertRowid)) });
}));
r.patch('/programs/:id', h((req, res) => {
  const p = db.prepare('SELECT * FROM programs WHERE id = ?').get(Number(req.params.id));
  if (!p) throw notFound();
  const v = cleanProgram(req.body || {});
  if (Object.keys(v).length) {
    db.prepare(`UPDATE programs SET ${Object.keys(v).map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...Object.values(v), p.id);
  }
  res.json({ program: parseProgram(db.prepare('SELECT * FROM programs WHERE id = ?').get(p.id)) });
}));

export default r;
