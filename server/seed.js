import bcrypt from 'bcryptjs';
import { db, tx } from './db.js';
import { programs } from './data/programs.js';
import { fileURLToPath } from 'node:url';

// Demo accounts for local development only. Change or remove before deploying.
export const DEMO = {
  admin: { email: process.env.ADMIN_EMAIL || 'admin@ribriz.test', password: process.env.ADMIN_PASSWORD || 'Admin#2026' },
  client: { email: 'client@ribriz.test', password: 'Client#2026' },
  staff: { email: 'staff@ribriz.test', password: 'Staff#2026' },
};

/** Development only: an employee account with a case, tasks and a lead, so the workspace has something to show. */
export function ensureDemoTeam() {
  if (process.env.NODE_ENV === 'production') return;
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(DEMO.staff.email)) return;
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
  const prog = db.prepare('SELECT * FROM programs WHERE slug = ?').get('spain-digital-nomad');
  if (!admin || !prog) return;
  tx(() => {
    const ins = db.prepare('INSERT INTO users (email, password_hash, name, role, job_title, nationality, phone) VALUES (?,?,?,?,?,?,?)');
    const staff = Number(ins.run(DEMO.staff.email, bcrypt.hashSync(DEMO.staff.password, 10), 'Maria Santos', 'staff', 'Case Manager', null, null).lastInsertRowid);
    // A sample client who never signs in (random password).
    const client = Number(ins.run('daniel.okafor@example.com', bcrypt.hashSync(String(Math.random()) + Date.now(), 10), 'Daniel Okafor', 'client', null, 'Nigeria', '+234 800 000 0000').lastInsertRowid);
    const appId = Number(db.prepare(`INSERT INTO applications (ref, user_id, program_id, package, status, assigned_to, dependents, monthly_income_eur, employment_type, target_date)
      VALUES ('RB-5E9C02', ?, ?, '', 'documents', ?, 0, 4100, 'freelancer', date('now','+40 days'))`).run(client, prog.id, staff).lastInsertRowid);
    const dIns = db.prepare('INSERT INTO documents (application_id, key, label, hint, required, status) VALUES (?,?,?,?,?,?)');
    JSON.parse(prog.documents).forEach((d, i) => dIns.run(appId, d.key, d.label, d.hint, d.required ? 1 : 0, i < 3 ? 'approved' : 'missing'));
    const ev = db.prepare("INSERT INTO application_events (application_id, actor_id, type, message, internal, created_at) VALUES (?,?,?,?,?, datetime('now', ?))");
    ev.run(appId, client, 'created', 'Application opened', 0, '-9 days');
    ev.run(appId, staff, 'status', 'Status changed to Document collection', 0, '-8 days');
    ev.run(appId, staff, 'note', 'Client invoices from 3 foreign clients — check they cover 3 months.', 1, '-8 days');
    const msg = db.prepare("INSERT INTO messages (application_id, sender_id, body, read_at, created_at) VALUES (?,?,?,?, datetime('now', ?))");
    msg.run(appId, staff, 'Hi Daniel, I’m Maria and I’ll be handling your Spain application. Your passport, photo and CV are approved. Next: your client contracts and the last three months of invoices.', '2026-01-01', '-8 days');
    msg.run(appId, client, 'Thanks Maria. One of my clients pays through a platform rather than a contract — is a platform statement acceptable?', null, '-1 days');
    const t = db.prepare("INSERT INTO tasks (title, notes, application_id, assigned_to, created_by, due_date) VALUES (?,?,?,?,?, date('now', ?))");
    t.run('Answer Daniel about platform payment statements', 'Check whether the consulate accepts platform statements in place of a contract.', appId, staff, staff, '+0 days');
    t.run('Book translation of Daniel’s criminal record certificate', null, appId, staff, admin.id, '+3 days');
    t.run('Weekly pipeline review', null, null, staff, admin.id, '+5 days');
    db.prepare("UPDATE leads SET assigned_to = ?, status = 'contacted', notes = 'Called on Tuesday. Sending the Spain checklist.' WHERE id = (SELECT MIN(id) FROM leads)").run(staff);
  });
  console.log('Added demo employee workspace data.');
}

const PCOLS = ['slug', 'country', 'country_code', 'flag', 'name', 'route_type', 'summary', 'income_requirement', 'min_monthly_income_eur', 'min_investment_eur', 'duration', 'renewal', 'path_to_pr', 'processing_time', 'family_allowed', 'gov_fee', 'presence', 'tax_note', 'highlights', 'requirements', 'documents', 'eligibility', 'caveats', 'official_url', 'status', 'featured', 'sort'];

export function upsertPrograms() {
  const stmt = db.prepare(`INSERT INTO programs (${PCOLS.join(',')}) VALUES (${PCOLS.map(() => '?').join(',')})
    ON CONFLICT(slug) DO NOTHING`);
  tx(() => {
    for (const p of programs) {
      const row = { family_allowed: 1, status: 'open', featured: 0, sort: 100, ...p };
      stmt.run(...PCOLS.map((c) => {
        const v = row[c];
        if (v === undefined) return null;
        return typeof v === 'object' && v !== null ? JSON.stringify(v) : v;
      }));
    }
  });
}

export function seedIfEmpty() {
  upsertPrograms();
  const n = db.prepare('SELECT COUNT(*) n FROM users').get().n;
  if (n > 0) return;
  const ins = db.prepare('INSERT INTO users (email, password_hash, name, role, nationality, phone) VALUES (?,?,?,?,?,?)');
  const admin = ins.run(DEMO.admin.email, bcrypt.hashSync(DEMO.admin.password, 10), 'Ribriz Admin', 'admin', null, null);
  const client = ins.run(DEMO.client.email, bcrypt.hashSync(DEMO.client.password, 10), 'Alex Morgan', 'client', 'United States', '+1 555 0100');

  // A sample in-progress case so the dashboards have something to show.
  const prog = db.prepare('SELECT * FROM programs WHERE slug = ?').get('portugal-d8-digital-nomad');
  const appId = Number(db.prepare(`INSERT INTO applications (ref, user_id, program_id, package, status, assigned_to, dependents, monthly_income_eur, employment_type, target_date)
    VALUES ('RB-24D8A1', ?, ?, '', 'documents', ?, 1, 6200, 'remote_employee', date('now','+75 days'))`)
    .run(client.lastInsertRowid, prog.id, admin.lastInsertRowid).lastInsertRowid);
  const docs = JSON.parse(prog.documents);
  const dIns = db.prepare('INSERT INTO documents (application_id, key, label, hint, required, status) VALUES (?,?,?,?,?,?)');
  docs.forEach((d, i) => dIns.run(appId, d.key, d.label, d.hint, d.required ? 1 : 0, i < 2 ? 'approved' : 'missing'));
  const ev = db.prepare('INSERT INTO application_events (application_id, actor_id, type, message, created_at) VALUES (?,?,?,?, datetime(\'now\', ?))');
  ev.run(appId, client.lastInsertRowid, 'created', 'Application opened', '-6 days');
  ev.run(appId, admin.lastInsertRowid, 'status', 'Status changed to Document collection', '-5 days');
  db.prepare('INSERT INTO messages (application_id, sender_id, body, created_at) VALUES (?,?,?, datetime(\'now\',\'-5 days\'))')
    .run(appId, admin.lastInsertRowid, 'Hi Alex — welcome aboard! I’m your case manager. Your passport and photos are approved. Next up: the employer letter and 3 months of payslips. Let me know if anything is unclear.');
  db.prepare(`INSERT INTO leads (name, email, nationality, interest, message, source) VALUES
    ('Priya Shah', 'priya@example.com', 'India', 'spain-digital-nomad', 'Remote software engineer, earning ~€4.5k/mo. Want to move to Valencia with my husband.', 'contact'),
    ('Tom Becker', 'tom@example.com', 'Canada', 'estonia-startup-visa', 'Building a B2B SaaS, pre-seed. Is Estonia a good fit?', 'contact')`).run();
  console.log('Seeded demo data.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--reset')) {
    db.exec('DELETE FROM assessments; DELETE FROM leads; DELETE FROM messages; DELETE FROM documents; DELETE FROM application_events; DELETE FROM applications; DELETE FROM programs; DELETE FROM emails; DELETE FROM password_resets; DELETE FROM users; DELETE FROM sqlite_sequence;');
  }
  seedIfEmpty();
  ensureDemoTeam();
  console.log('Done. Admin:', DEMO.admin.email, '/ Employee:', DEMO.staff.email, '/ Client:', DEMO.client.email, '(passwords in server/seed.js)');
}
