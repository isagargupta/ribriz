// Case handling for the whole team. Employees see the cases assigned to them; admins see every case.
import { Router } from 'express';
import { db } from '../db.js';
import { requireStaff } from '../auth.js';
import { h, str, bad, notFound, STATUSES, statusLabel } from '../util.js';
import { loadApp, appDetail, logEvent } from './applications.js';
import { notify } from '../notify.js';
import { taskRows } from './workspace.js';

const r = Router();
r.use(requireStaff);

export const team = () => db.prepare("SELECT id, name, role, job_title FROM users WHERE role IN ('staff','admin') AND active = 1 ORDER BY name").all();
const detail = (req, app) => ({ ...appDetail(req, app), team: team(), tasks: taskRows('t.application_id = ?', [app.id]) });

r.get('/', h((req, res) => {
  const where = ['1=1'];
  const args = [];
  // Employees only ever see their own cases; admins can narrow to theirs with ?scope=mine.
  if (req.user.role !== 'admin' || req.query.scope === 'mine') { where.push('a.assigned_to = ?'); args.push(req.user.id); }
  if (req.query.status === 'open') where.push("a.status NOT IN ('approved','rejected','withdrawn')");
  else if (req.query.status) { where.push('a.status = ?'); args.push(String(req.query.status)); }
  if (req.query.manager) { where.push('a.assigned_to = ?'); args.push(Number(req.query.manager)); }
  if (req.query.q) {
    where.push('(a.ref LIKE ? OR u.name LIKE ? OR u.email LIKE ? OR p.name LIKE ?)');
    const q = `%${String(req.query.q).slice(0, 60)}%`;
    args.push(q, q, q, q);
  }
  if (req.query.attention === '1') where.push(`(EXISTS (SELECT 1 FROM documents d WHERE d.application_id = a.id AND d.status = 'uploaded')
    OR EXISTS (SELECT 1 FROM messages m WHERE m.application_id = a.id AND m.sender_id = a.user_id AND m.read_at IS NULL))`);
  const rows = db.prepare(`SELECT a.id, a.ref, a.status, a.created_at, a.updated_at, a.target_date, a.dependents, a.assigned_to, u.name client_name, u.email client_email,
      p.name program_name, p.flag, p.country_code, m.name manager_name,
      (SELECT COUNT(*) FROM documents d WHERE d.application_id = a.id AND d.status = 'uploaded') docs_pending,
      (SELECT COUNT(*) FROM documents d WHERE d.application_id = a.id AND d.required = 1) docs_total,
      (SELECT COUNT(*) FROM documents d WHERE d.application_id = a.id AND d.required = 1 AND d.status = 'approved') docs_approved,
      (SELECT COUNT(*) FROM messages x WHERE x.application_id = a.id AND x.sender_id = a.user_id AND x.read_at IS NULL) unread,
      (SELECT COUNT(*) FROM tasks t WHERE t.application_id = a.id AND t.done_at IS NULL) open_tasks
    FROM applications a JOIN users u ON u.id = a.user_id JOIN programs p ON p.id = a.program_id LEFT JOIN users m ON m.id = a.assigned_to
    WHERE ${where.join(' AND ')} ORDER BY a.updated_at DESC LIMIT 500`).all(...args);
  res.json({ applications: rows.map((x) => ({ ...x, status_label: statusLabel(x.status) })) });
}));

r.get('/:id', h((req, res) => {
  const app = loadApp(req, req.params.id);
  db.prepare("UPDATE messages SET read_at = datetime('now') WHERE application_id = ? AND sender_id = ? AND read_at IS NULL").run(app.id, app.user_id);
  res.json(detail(req, app));
}));

r.patch('/:id', h((req, res) => {
  const app = loadApp(req, req.params.id);
  const b = req.body || {};
  if (b.status && b.status !== app.status) {
    if (!STATUSES.some((s) => s.id === b.status)) throw bad('Unknown status.');
    db.prepare('UPDATE applications SET status = ? WHERE id = ?').run(b.status, app.id);
    logEvent(app.id, req.user.id, 'status', `Status changed to ${statusLabel(b.status)}${b.statusNote ? ` — ${String(b.statusNote).slice(0, 500)}` : ''}`);
    if (b.notifyClient !== false) notify.statusChanged(app.id, b.status, b.statusNote ? String(b.statusNote).slice(0, 500) : null);
  }
  if (b.target_date !== undefined) db.prepare('UPDATE applications SET target_date = ? WHERE id = ?').run(str(b.target_date, { field: 'Target date', max: 20 }), app.id);
  if (b.note) logEvent(app.id, req.user.id, 'note', str(b.note, { field: 'Note', required: true, max: 4000 }), 1);
  let handedOver = false;
  if (b.assigned_to !== undefined && Number(b.assigned_to) !== app.assigned_to) {
    const m = db.prepare("SELECT id, name, email FROM users WHERE id = ? AND role IN ('staff','admin') AND active = 1").get(Number(b.assigned_to));
    if (!m) throw bad('Team member not found.');
    db.prepare('UPDATE applications SET assigned_to = ? WHERE id = ?').run(m.id, app.id);
    logEvent(app.id, req.user.id, 'assign', `Case assigned to ${m.name}`, 1);
    if (m.id !== req.user.id) notify.caseAssigned(app.id, m, req.user);
    handedOver = req.user.role !== 'admin' && m.id !== req.user.id;
  }
  // An employee who hands a case to a colleague no longer has access to it.
  if (handedOver) return res.json({ handedOver: true });
  res.json(detail(req, loadApp(req, app.id)));
}));

r.patch('/:id/documents/:docId', h((req, res) => {
  const app = loadApp(req, req.params.id);
  const doc = db.prepare('SELECT * FROM documents WHERE id = ? AND application_id = ?').get(Number(req.params.docId), app.id);
  if (!doc) throw notFound();
  const status = req.body.status;
  if (!['approved', 'rejected', 'missing', 'uploaded'].includes(status)) throw bad('Invalid status.');
  if (status === 'approved' && !doc.stored_name) throw bad('Nothing uploaded to approve yet.');
  const note = str(req.body.note, { field: 'Note', max: 1000 });
  if (status === 'rejected' && !note) throw bad('Please tell the client why the document was rejected.');
  db.prepare("UPDATE documents SET status = ?, reviewer_note = ?, reviewed_at = datetime('now'), required = COALESCE(?, required) WHERE id = ?")
    .run(status, note, req.body.required === undefined ? null : (req.body.required ? 1 : 0), doc.id);
  logEvent(app.id, req.user.id, 'document', `${status === 'approved' ? 'Approved' : status === 'rejected' ? 'Requested changes to' : 'Updated'} “${doc.label}”${note ? ` — ${note}` : ''}`);
  if (status !== doc.status) notify.documentReviewed(app.id, doc, status, note);
  res.json(detail(req, loadApp(req, app.id)));
}));

export default r;
