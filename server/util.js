export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const bad = (msg) => new HttpError(400, msg);
export const notFound = (msg = 'Not found.') => new HttpError(404, msg);

/** Wrap a sync/async handler so thrown errors go to the error middleware. */
export const h = (fn) => (req, res, next) => {
  try { const r = fn(req, res, next); if (r?.catch) r.catch(next); } catch (e) { next(e); }
};

export function str(v, { field, min = 0, max = 2000, required = false } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) throw bad(`${field} is required.`);
    return null;
  }
  const s = String(v).trim();
  if (required && s.length < Math.max(1, min)) throw bad(`${field} is required.`);
  if (s.length < min) throw bad(`${field} must be at least ${min} characters.`);
  if (s.length > max) throw bad(`${field} must be at most ${max} characters.`);
  return s;
}
export function email(v) {
  const s = str(v, { field: 'Email', required: true, max: 200 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) throw bad('Please enter a valid email address.');
  return s;
}
export function int(v, { field, min = 0, max = 1e9, def = null } = {}) {
  if (v === undefined || v === null || v === '') return def;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < min || n > max) throw bad(`${field} must be a number between ${min} and ${max}.`);
  return n;
}

export const STATUSES = [
  { id: 'intake', label: 'Intake & eligibility check' },
  { id: 'documents', label: 'Document collection' },
  { id: 'review', label: 'Final review & forms' },
  { id: 'filed', label: 'Submitted to authorities' },
  { id: 'decision', label: 'Awaiting decision' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Refused' },
  { id: 'withdrawn', label: 'Withdrawn' },
];
export const statusLabel = (id) => STATUSES.find((s) => s.id === id)?.label || id;
