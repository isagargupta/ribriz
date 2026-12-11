import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(process.env.DB_PATH || path.join(DATA_DIR, 'app.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'client' CHECK (role IN ('client','staff','admin')),
  phone TEXT, nationality TEXT, country_of_residence TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS programs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  country TEXT NOT NULL, country_code TEXT NOT NULL, flag TEXT NOT NULL,
  name TEXT NOT NULL,
  route_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  income_requirement TEXT,
  min_monthly_income_eur INTEGER,
  min_investment_eur INTEGER,
  duration TEXT, renewal TEXT, path_to_pr TEXT, processing_time TEXT,
  family_allowed INTEGER NOT NULL DEFAULT 1,
  gov_fee TEXT, presence TEXT, tax_note TEXT,
  highlights TEXT NOT NULL DEFAULT '[]',
  requirements TEXT NOT NULL DEFAULT '[]',
  documents TEXT NOT NULL DEFAULT '[]',
  eligibility TEXT NOT NULL DEFAULT '{}',
  caveats TEXT,
  official_url TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','limited')),
  featured INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 100,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  program_id INTEGER NOT NULL REFERENCES programs(id),
  package TEXT NOT NULL DEFAULT '', -- legacy, no longer used
  status TEXT NOT NULL DEFAULT 'intake',
  assigned_to INTEGER REFERENCES users(id),
  dependents INTEGER NOT NULL DEFAULT 0,
  monthly_income_eur INTEGER,
  employment_type TEXT,
  target_date TEXT,
  client_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS application_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users(id),
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  internal INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  hint TEXT,
  required INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'missing' CHECK (status IN ('missing','uploaded','approved','rejected')),
  stored_name TEXT, original_name TEXT, mime TEXT, size INTEGER,
  reviewer_note TEXT,
  uploaded_at TEXT, reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);


CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT, nationality TEXT,
  interest TEXT, message TEXT, preferred_date TEXT,
  source TEXT NOT NULL DEFAULT 'contact',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','converted','closed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  email TEXT,
  answers TEXT NOT NULL,
  top_matches TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_email TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  application_id INTEGER REFERENCES applications(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  subject TEXT NOT NULL,
  html TEXT NOT NULL,
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','logged','failed','skipped')),
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at TEXT
);

CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_app_user ON applications(user_id);
CREATE INDEX IF NOT EXISTS idx_email_created ON emails(created_at);
CREATE INDEX IF NOT EXISTS idx_doc_app ON documents(application_id);
CREATE INDEX IF NOT EXISTS idx_msg_app ON messages(application_id);
CREATE INDEX IF NOT EXISTS idx_evt_app ON application_events(application_id);
`);

// Additive migrations for databases created by earlier versions.
function addColumn(table, col, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
addColumn('users', 'email_notifications', 'INTEGER NOT NULL DEFAULT 1');
addColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 0');

// Databases created before employee accounts existed only allow client/admin in users.role.
// SQLite cannot alter a CHECK constraint, so rebuild the table once (foreign keys off so nothing cascades).
if (!db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get().sql.includes("'staff'")) {
  const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name).join(', ');
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    db.exec(`CREATE TABLE users_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'client' CHECK (role IN ('client','staff','admin')),
      phone TEXT, nationality TEXT, country_of_residence TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      email_notifications INTEGER NOT NULL DEFAULT 1,
      token_version INTEGER NOT NULL DEFAULT 0
    )`);
    db.exec(`INSERT INTO users_new (${cols}) SELECT ${cols} FROM users`);
    db.exec('DROP TABLE users');
    db.exec('ALTER TABLE users_new RENAME TO users');
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; } finally { db.exec('PRAGMA foreign_keys = ON'); }
}
addColumn('users', 'active', 'INTEGER NOT NULL DEFAULT 1');
addColumn('users', 'job_title', 'TEXT');
addColumn('leads', 'assigned_to', 'INTEGER REFERENCES users(id)');
addColumn('leads', 'notes', 'TEXT');

db.exec(`
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  notes TEXT,
  application_id INTEGER REFERENCES applications(id) ON DELETE CASCADE,
  assigned_to INTEGER NOT NULL REFERENCES users(id),
  created_by INTEGER NOT NULL REFERENCES users(id),
  due_date TEXT,
  done_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_task_owner ON tasks(assigned_to, done_at);
CREATE INDEX IF NOT EXISTS idx_task_app ON tasks(application_id);
CREATE INDEX IF NOT EXISTS idx_app_manager ON applications(assigned_to);
`);

/** Run fn inside a transaction. */
export function tx(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const JSON_COLS = ['highlights', 'requirements', 'documents', 'eligibility'];
export function parseProgram(row) {
  if (!row) return row;
  const p = { ...row };
  for (const c of JSON_COLS) if (typeof p[c] === 'string') p[c] = JSON.parse(p[c]);
  p.family_allowed = !!p.family_allowed;
  p.featured = !!p.featured;
  p.active = !!p.active;
  return p;
}
