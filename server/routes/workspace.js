// The employee workspace: a personal day view, tasks, leads and the team directory.
import { Router } from 'express';
import { db } from '../db.js';
import { requireStaff } from '../auth.js';
import { h, str, bad, notFound, statusLabel } from '../util.js';
import { loadApp } from './applications.js';
import { notify } from '../notify.js';

const r = Router();
r.use(requireStaff);

const OPEN = "a.status NOT IN ('approved','rejected','withdrawn')";
const isoDate = (v, field) => {
  const s = str(v, { field, max: 10 });
  if (s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw bad(`${field} must be a date.`);
  return s;
};

export function taskRows(where, args, limit = 300) {
  return db.prepare(`SELECT t.*, o.name assignee_name, c.name creator_name, a.ref app_ref, u.name client_name, a.assigned_to app_manager
    FROM tasks t JOIN users o ON o.id = t.assigned_to JOIN users c ON c.id = t.created_by
    LEFT JOIN applications a ON a.id = t.application_id LEFT JOIN users u ON u.id = a.user_id
    WHERE ${where} ORDER BY t.done_at IS NOT NULL, t.due_date IS NULL, t.due_date, t.id DESC LIMIT ${limit}`).all(...args);
}
const teamMember = (id) => db.prepare("SELECT id, name, email FROM users WHERE id = ? AND role IN ('staff','admin') AND active = 1").get(Number(id));

// ── Today ──────────────────────────────────────────────
r.get('/summary', h((req, res) => {
  const me = req.user.id;
  const one = (sql, ...a) => db.prepare(sql).get(...a).n;
  const attention = db.prepare(`SELECT a.id, a.ref, a.status, u.name client_name, p.name program_name, p.country_code,
      (SELECT COUNT(*) FROM documents d WHERE d.application_id = a.id AND d.status = 'uploaded') docs_pending,
      (SELECT COUNT(*) FROM messages x WHERE x.application_id = a.id AND x.sender_id = a.user_id AND x.read_at IS NULL) unread
    FROM applications a JOIN users u ON u.id = a.user_id JOIN programs p ON p.id = a.program_id
    WHERE a.assigned_to = ? AND ${OPEN} AND (docs_pending > 0 OR unread > 0) ORDER BY unread DESC, docs_pending DESC, a.updated_at LIMIT 8`).all(me);
  const upcoming = db.prepare(`SELECT a.id, a.ref, a.status, a.target_date, u.name client_name, p.name program_name, p.country_code
    FROM applications a JOIN users u ON u.id = a.user_id JOIN programs p ON p.id = a.program_id
    WHERE a.assigned_to = ? AND ${OPEN} AND a.target_date IS NOT NULL AND a.target_date <= date('now','+60 days')
    ORDER BY a.target_date LIMIT 6`).all(me);
  const activity = db.prepare(`SELECT e.id, e.type, e.message, e.created_at, e.application_id, a.ref, x.name actor_name, u.name client_name
    FROM application_events e JOIN applications a ON a.id = e.application_id JOIN users u ON u.id = a.user_id LEFT JOIN users x ON x.id = e.actor_id
    WHERE a.assigned_to = ? AND COALESCE(e.actor_id, 0) != ? ORDER BY e.created_at DESC, e.id DESC LIMIT 8`).all(me, me);
  res.json({
    myCases: one(`SELECT COUNT(*) n FROM applications a WHERE a.assigned_to = ? AND ${OPEN}`, me),
    docsToReview: one(`SELECT COUNT(*) n FROM documents d JOIN applications a ON a.id = d.application_id WHERE a.assigned_to = ? AND d.status = 'uploaded'`, me),
    unread: one('SELECT COUNT(*) n FROM messages m JOIN applications a ON a.id = m.application_id WHERE a.assigned_to = ? AND m.sender_id = a.user_id AND m.read_at IS NULL', me),
    tasksOpen: one('SELECT COUNT(*) n FROM tasks WHERE assigned_to = ? AND done_at IS NULL', me),
    tasksDue: one("SELECT COUNT(*) n FROM tasks WHERE assigned_to = ? AND done_at IS NULL AND due_date <= date('now')", me),
    leadsUnclaimed: one("SELECT COUNT(*) n FROM leads WHERE assigned_to IS NULL AND status = 'new'"),
    myLeads: one("SELECT COUNT(*) n FROM leads WHERE assigned_to = ? AND status IN ('new','contacted')", me),
    attention: attention.map((x) => ({ ...x, status_label: statusLabel(x.status) })),
    upcoming: upcoming.map((x) => ({ ...x, status_label: statusLabel(x.status) })),
    tasks: taskRows('t.assigned_to = ? AND t.done_at IS NULL', [me], 10),
    activity,
  });
}));

// ── Tasks ──────────────────────────────────────────────
r.get('/tasks', h((req, res) => {
  const where = [];
  const args = [];
  const who = req.query.who || 'me';
  if (who === 'me') { where.push('t.assigned_to = ?'); args.push(req.user.id); }
  else if (who === 'delegated') { where.push('t.created_by = ? AND t.assigned_to != ?'); args.push(req.user.id, req.user.id); }
  else if (who !== 'team') { where.push('t.assigned_to = ?'); args.push(Number(who)); }
  if (req.query.status === 'done') where.push("t.done_at >= datetime('now','-30 days')");
  else where.push('t.done_at IS NULL');
  res.json({ tasks: taskRows(where.join(' AND ') || '1=1', args) });
}));

function canEdit(req, t) {
  return req.user.role === 'admin' || t.assigned_to === req.user.id || t.created_by === req.user.id;
}

r.post('/tasks', h((req, res) => {
  const b = req.body || {};
  const title = str(b.title, { field: 'Task', required: true, min: 2, max: 200 });
  const assignee = b.assigned_to ? teamMember(b.assigned_to) : { id: req.user.id };
  if (!assignee) throw bad('Team member not found.');
  const appId = b.application_id ? loadApp(req, b.application_id).id : null;
  const id = Number(db.prepare('INSERT INTO tasks (title, notes, application_id, assigned_to, created_by, due_date) VALUES (?,?,?,?,?,?)')
    .run(title, str(b.notes, { field: 'Notes', max: 2000 }), appId, assignee.id, req.user.id, isoDate(b.due_date, 'Due date')).lastInsertRowid);
  const task = taskRows('t.id = ?', [id])[0];
  if (assignee.id !== req.user.id) notify.taskAssigned(task, assignee, req.user);
  res.status(201).json({ task });
}));

r.patch('/tasks/:id', h((req, res) => {
  const t = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(req.params.id));
  if (!t || !canEdit(req, t)) throw notFound('Task not found.');
  const b = req.body || {};
  if (b.done !== undefined) db.prepare("UPDATE tasks SET done_at = CASE WHEN ? THEN datetime('now') ELSE NULL END WHERE id = ?").run(b.done ? 1 : 0, t.id);
  if (b.title !== undefined) db.prepare('UPDATE tasks SET title = ? WHERE id = ?').run(str(b.title, { field: 'Task', required: true, min: 2, max: 200 }), t.id);
  if (b.notes !== undefined) db.prepare('UPDATE tasks SET notes = ? WHERE id = ?').run(str(b.notes, { field: 'Notes', max: 2000 }), t.id);
  if (b.due_date !== undefined) db.prepare('UPDATE tasks SET due_date = ? WHERE id = ?').run(isoDate(b.due_date, 'Due date'), t.id);
  if (b.assigned_to !== undefined && Number(b.assigned_to) !== t.assigned_to) {
    const m = teamMember(b.assigned_to);
    if (!m) throw bad('Team member not found.');
    db.prepare('UPDATE tasks SET assigned_to = ? WHERE id = ?').run(m.id, t.id);
    if (m.id !== req.user.id) notify.taskAssigned(taskRows('t.id = ?', [t.id])[0], m, req.user);
  }
  res.json({ task: taskRows('t.id = ?', [t.id])[0] });
}));

r.delete('/tasks/:id', h((req, res) => {
  const t = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(req.params.id));
  if (!t || !canEdit(req, t)) throw notFound('Task not found.');
  db.prepare('DELETE FROM tasks WHERE id = ?').run(t.id);
  res.json({ ok: true });
}));

// ── Leads ──────────────────────────────────────────────
const leadRows = (where, args) => db.prepare(`SELECT l.*, o.name owner_name FROM leads l LEFT JOIN users o ON o.id = l.assigned_to
  WHERE ${where} ORDER BY l.status = 'new' DESC, l.created_at DESC LIMIT 500`).all(...args);

r.get('/leads', h((req, res) => {
  const where = [];
  const args = [];
  const view = req.query.view || 'mine';
  if (view === 'mine') { where.push('l.assigned_to = ?'); args.push(req.user.id); }
  else if (view === 'unclaimed') where.push('l.assigned_to IS NULL');
  if (req.query.status) { where.push('l.status = ?'); args.push(String(req.query.status)); }
  else if (view !== 'all') where.push("l.status IN ('new','contacted')");
  res.json({ leads: leadRows(where.join(' AND ') || '1=1', args) });
}));

r.patch('/leads/:id', h((req, res) => {
  const l = db.prepare('SELECT * FROM leads WHERE id = ?').get(Number(req.params.id));
  if (!l) throw notFound();
  const b = req.body || {};
  const mine = l.assigned_to === req.user.id;
  if (b.claim) {
    if (l.assigned_to && !mine && req.user.role !== 'admin') throw bad('A colleague is already handling this lead.');
    db.prepare('UPDATE leads SET assigned_to = ? WHERE id = ?').run(req.user.id, l.id);
  } else if (!mine && req.user.role !== 'admin') throw bad('Claim this lead before updating it.');
  if (b.assigned_to !== undefined && !b.claim) {
    const m = b.assigned_to ? teamMember(b.assigned_to) : null;
    if (b.assigned_to && !m) throw bad('Team member not found.');
    db.prepare('UPDATE leads SET assigned_to = ? WHERE id = ?').run(m?.id ?? null, l.id);
  }
  if (b.status !== undefined) {
    if (!['new', 'contacted', 'converted', 'closed'].includes(b.status)) throw bad('Invalid status.');
    db.prepare('UPDATE leads SET status = ? WHERE id = ?').run(b.status, l.id);
  }
  if (b.notes !== undefined) db.prepare('UPDATE leads SET notes = ? WHERE id = ?').run(str(b.notes, { field: 'Notes', max: 4000 }), l.id);
  res.json({ lead: leadRows('l.id = ?', [l.id])[0] });
}));

// ── Team directory ─────────────────────────────────────
r.get('/team', h((req, res) => {
  const rows = db.prepare(`SELECT u.id, u.name, u.email, u.role, u.job_title, u.phone,
      (SELECT COUNT(*) FROM applications a WHERE a.assigned_to = u.id AND ${OPEN}) open_cases,
      (SELECT COUNT(*) FROM tasks t WHERE t.assigned_to = u.id AND t.done_at IS NULL) open_tasks
    FROM users u WHERE u.role IN ('staff','admin') AND u.active = 1 ORDER BY u.name`).all();
  res.json({ team: rows });
}));

export default r;
