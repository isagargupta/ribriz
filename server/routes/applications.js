import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { db, tx, parseProgram, UPLOAD_DIR } from '../db.js';
import { requireAuth, randomRef, isStaff } from '../auth.js';
import { h, str, int, bad, notFound, HttpError, statusLabel } from '../util.js';
import { notify } from '../notify.js';

const r = Router();
r.use(requireAuth);

const ALLOWED = new Map([
  ['application/pdf', '.pdf'], ['image/jpeg', '.jpg'], ['image/png', '.png'], ['image/heic', '.heic'], ['image/webp', '.webp'],
  ['application/msword', '.doc'], ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
]);
export const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + (ALLOWED.get(file.mimetype) || '')),
  }),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => (ALLOWED.has(file.mimetype) ? cb(null, true) : cb(new HttpError(400, 'Only PDF, JPG, PNG, HEIC, WEBP or Word files are accepted.'))),
});

/** Load an application the current user may access: the client who owns it, the employee it is assigned to, or any admin. */
export function loadApp(req, id) {
  const app = db.prepare(`SELECT a.*, p.name program_name, p.slug program_slug, p.flag, p.country_code, p.country, p.route_type, p.official_url,
      u.name client_name, u.email client_email, u.phone client_phone, u.nationality client_nationality,
      m.name manager_name
    FROM applications a JOIN programs p ON p.id = a.program_id JOIN users u ON u.id = a.user_id
    LEFT JOIN users m ON m.id = a.assigned_to WHERE a.id = ?`).get(Number(id));
  if (!app) throw notFound('Application not found.');
  const ok = req.user.role === 'admin' || (req.user.role === 'staff' ? app.assigned_to === req.user.id : app.user_id === req.user.id);
  if (!ok) throw notFound('Application not found.');
  return app;
}

export function appDetail(req, app) {
  const isAdmin = isStaff(req.user);
  const documents = db.prepare('SELECT id, key, label, hint, required, status, original_name, mime, size, reviewer_note, uploaded_at, reviewed_at FROM documents WHERE application_id = ? ORDER BY required DESC, id').all(app.id);
  const events = db.prepare(`SELECT e.*, u.name actor_name FROM application_events e LEFT JOIN users u ON u.id = e.actor_id
    WHERE application_id = ? ${isAdmin ? '' : 'AND internal = 0'} ORDER BY e.created_at DESC, e.id DESC`).all(app.id);
  const messages = db.prepare(`SELECT m.id, m.body, m.created_at, m.read_at, m.sender_id, u.name sender_name, u.role sender_role
    FROM messages m JOIN users u ON u.id = m.sender_id WHERE application_id = ? ORDER BY m.created_at, m.id`).all(app.id);
  const req_ = documents.filter((d) => d.required);
  const progress = req_.length ? Math.round((req_.filter((d) => d.status === 'approved').length / req_.length) * 100) : 0;
  return { application: { ...app, status_label: statusLabel(app.status) }, documents, events, messages, progress };
}

/** The active team member with the fewest open cases; employees before admins on a tie. */
export function nextCaseManager() {
  return db.prepare(`SELECT u.id FROM users u WHERE u.role IN ('staff','admin') AND u.active = 1
    ORDER BY (SELECT COUNT(*) FROM applications a WHERE a.assigned_to = u.id AND a.status NOT IN ('approved','rejected','withdrawn')),
      u.role = 'admin', u.id LIMIT 1`).get()?.id ?? null;
}

export function logEvent(appId, actorId, type, message, internal = 0) {
  db.prepare('INSERT INTO application_events (application_id, actor_id, type, message, internal) VALUES (?,?,?,?,?)').run(appId, actorId, type, message, internal ? 1 : 0);
  db.prepare("UPDATE applications SET updated_at = datetime('now') WHERE id = ?").run(appId);
}


// List my applications
r.get('/', h((req, res) => {
  const rows = db.prepare(`SELECT a.id, a.ref, a.status, a.created_at, a.updated_at, a.target_date, p.name program_name, p.flag, p.country_code, p.country, p.slug program_slug,
      (SELECT COUNT(*) FROM documents d WHERE d.application_id = a.id AND d.required = 1) docs_total,
      (SELECT COUNT(*) FROM documents d WHERE d.application_id = a.id AND d.required = 1 AND d.status = 'approved') docs_approved,
      (SELECT COUNT(*) FROM documents d WHERE d.application_id = a.id AND d.status IN ('missing','rejected') AND d.required = 1) docs_todo,
      (SELECT COUNT(*) FROM messages m JOIN users s ON s.id = m.sender_id WHERE m.application_id = a.id AND s.id != a.user_id AND m.read_at IS NULL) unread
    FROM applications a JOIN programs p ON p.id = a.program_id WHERE a.user_id = ? ORDER BY a.updated_at DESC`).all(req.user.id);
  res.json({ applications: rows.map((x) => ({ ...x, status_label: statusLabel(x.status) })) });
}));

// Start a new application
r.post('/', h((req, res) => {
  const b = req.body || {};
  const prog = db.prepare('SELECT * FROM programs WHERE slug = ? AND active = 1').get(String(b.program || ''));
  if (!prog) throw bad('Please choose a program.');
  if (prog.status === 'closed') throw bad('This program is closed to new applicants.');
  const dependents = int(b.dependents, { field: 'Dependents', max: 10, def: 0 });
  if (dependents > 0 && !prog.family_allowed) throw bad('This program does not allow dependents to be included.');
  const dup = db.prepare("SELECT id FROM applications WHERE user_id = ? AND program_id = ? AND status NOT IN ('approved','rejected','withdrawn')").get(req.user.id, prog.id);
  if (dup) throw bad('You already have an open application for this program.');
  const program = parseProgram(prog);

  const id = tx(() => {
    let ref;
    do { ref = randomRef('RB'); } while (db.prepare('SELECT 1 FROM applications WHERE ref = ?').get(ref));
    const appId = Number(db.prepare(`INSERT INTO applications (ref, user_id, program_id, package, dependents, monthly_income_eur, employment_type, target_date, client_notes, assigned_to)
      VALUES (?,?,?,'',?,?,?,?,?, ?)`).run(
      ref, req.user.id, prog.id, dependents,
      int(b.monthlyIncome, { field: 'Monthly income', max: 1e7 }),
      str(b.employmentType, { field: 'Employment type', max: 40 }),
      str(b.targetDate, { field: 'Target date', max: 20 }),
      str(b.notes, { field: 'Notes', max: 4000 }),
      nextCaseManager(),
    ).lastInsertRowid);
    const dIns = db.prepare('INSERT INTO documents (application_id, key, label, hint, required) VALUES (?,?,?,?,?)');
    for (const d of program.documents) dIns.run(appId, d.key, d.label, d.hint || null, d.required ? 1 : 0);
    if (dependents > 0) {
      dIns.run(appId, 'family_relationship', 'Proof of family relationship', 'Marriage / birth certificates, apostilled and translated.', 1);
      dIns.run(appId, 'dependent_passports', 'Dependents’ passports', 'Copies of every dependent’s passport.', 1);
    }
    logEvent(appId, req.user.id, 'created', 'Application opened');
    return appId;
  });
  notify.newApplication(id);
  res.status(201).json({ id });
}));

r.get('/:id', h((req, res) => {
  const app = loadApp(req, req.params.id);
  // Mark messages from the other side as read
  if (!isStaff(req.user)) {
    db.prepare("UPDATE messages SET read_at = datetime('now') WHERE application_id = ? AND sender_id != ? AND read_at IS NULL").run(app.id, req.user.id);
  }
  res.json(appDetail(req, app));
}));

// Update client-editable fields
r.patch('/:id', h((req, res) => {
  const app = loadApp(req, req.params.id);
  if (['approved', 'rejected', 'withdrawn'].includes(app.status)) throw bad('This application is closed.');
  const b = req.body || {};
  if (b.withdraw === true) {
    db.prepare("UPDATE applications SET status = 'withdrawn' WHERE id = ?").run(app.id);
    logEvent(app.id, req.user.id, 'status', 'Client withdrew the application');
  } else {
    db.prepare('UPDATE applications SET target_date = ?, client_notes = ?, monthly_income_eur = ? WHERE id = ?').run(
      str(b.target_date, { field: 'Target date', max: 20 }) ?? app.target_date,
      str(b.client_notes, { field: 'Notes', max: 4000 }) ?? app.client_notes,
      int(b.monthly_income_eur, { field: 'Monthly income', max: 1e7, def: app.monthly_income_eur }),
      app.id,
    );
    logEvent(app.id, req.user.id, 'update', 'Application details updated');
  }
  res.json(appDetail(req, loadApp(req, app.id)));
}));

// Upload a document for a checklist item
r.post('/:id/documents/:docId', upload.single('file'), h((req, res) => {
  const app = loadApp(req, req.params.id);
  const cleanup = () => req.file && fs.rm(req.file.path, () => {});
  if (!req.file) throw bad('Please choose a file to upload.');
  const doc = db.prepare('SELECT * FROM documents WHERE id = ? AND application_id = ?').get(Number(req.params.docId), app.id);
  if (!doc) { cleanup(); throw notFound('Document item not found.'); }
  if (doc.status === 'approved' && !isStaff(req.user)) { cleanup(); throw bad('This document is already approved.'); }
  if (doc.stored_name) fs.rm(path.join(UPLOAD_DIR, doc.stored_name), () => {});
  db.prepare(`UPDATE documents SET status = 'uploaded', stored_name = ?, original_name = ?, mime = ?, size = ?, uploaded_at = datetime('now'), reviewer_note = NULL, reviewed_at = NULL WHERE id = ?`)
    .run(req.file.filename, req.file.originalname.slice(0, 200), req.file.mimetype, req.file.size, doc.id);
  logEvent(app.id, req.user.id, 'document', `Uploaded “${doc.label}”`);
  if (!isStaff(req.user)) notify.documentUploaded(app.id, doc);
  res.json(appDetail(req, loadApp(req, app.id)));
}));

// Add a custom (extra) document slot
r.post('/:id/documents', h((req, res) => {
  const app = loadApp(req, req.params.id);
  const label = str(req.body.label, { field: 'Document name', required: true, min: 2, max: 120 });
  db.prepare('INSERT INTO documents (application_id, key, label, hint, required) VALUES (?,?,?,?,0)').run(app.id, 'extra_' + Date.now(), label, str(req.body.hint, { field: 'Hint', max: 300 }));
  res.json(appDetail(req, loadApp(req, app.id)));
}));

// Download a document (owner or case team)
r.get('/:id/documents/:docId/file', h((req, res) => {
  const app = loadApp(req, req.params.id);
  const doc = db.prepare('SELECT * FROM documents WHERE id = ? AND application_id = ?').get(Number(req.params.docId), app.id);
  if (!doc?.stored_name) throw notFound('File not found.');
  const fp = path.join(UPLOAD_DIR, path.basename(doc.stored_name));
  if (!fs.existsSync(fp)) throw notFound('File not found.');
  res.setHeader('Content-Type', doc.mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${encodeURIComponent(doc.original_name)}"`);
  fs.createReadStream(fp).pipe(res);
}));

// Delete an uploaded (not approved) file
r.delete('/:id/documents/:docId/file', h((req, res) => {
  const app = loadApp(req, req.params.id);
  const doc = db.prepare('SELECT * FROM documents WHERE id = ? AND application_id = ?').get(Number(req.params.docId), app.id);
  if (!doc) throw notFound();
  if (doc.status === 'approved' && !isStaff(req.user)) throw bad('Approved documents cannot be removed.');
  if (doc.stored_name) fs.rm(path.join(UPLOAD_DIR, doc.stored_name), () => {});
  db.prepare("UPDATE documents SET status = 'missing', stored_name = NULL, original_name = NULL, mime = NULL, size = NULL, uploaded_at = NULL WHERE id = ?").run(doc.id);
  logEvent(app.id, req.user.id, 'document', `Removed file for “${doc.label}”`);
  res.json(appDetail(req, loadApp(req, app.id)));
}));

// Messages
r.post('/:id/messages', h((req, res) => {
  const app = loadApp(req, req.params.id);
  const body = str(req.body.body, { field: 'Message', required: true, min: 1, max: 5000 });
  db.prepare('INSERT INTO messages (application_id, sender_id, body) VALUES (?,?,?)').run(app.id, req.user.id, body);
  if (isStaff(req.user)) db.prepare("UPDATE messages SET read_at = datetime('now') WHERE application_id = ? AND sender_id = ? AND read_at IS NULL").run(app.id, app.user_id);
  db.prepare("UPDATE applications SET updated_at = datetime('now') WHERE id = ?").run(app.id);
  notify.message(app.id, req.user, body);
  res.status(201).json(appDetail(req, loadApp(req, app.id)));
}));


export default r;
