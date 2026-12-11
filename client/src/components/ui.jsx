import { useEffect, useState, useCallback, createContext, useContext } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import Icon, { ROUTE_ICON } from './Icon.jsx';
import Flag from './Flag.jsx';
import { programPhoto } from '../content.js';

export { Icon, Flag, ROUTE_ICON };
export const ROUTE_LABELS = { digital_nomad: 'Digital Nomad', startup: 'Startup / Founder', golden: 'Investor', freelancer: 'Freelancer', passive: 'Passive Income', talent: 'Talent / Skilled' };

// SQLite returns UTC "YYYY-MM-DD HH:MM:SS"
export const toDate = (s) => (s ? new Date(s.length === 10 ? s + 'T00:00:00' : s.replace(' ', 'T') + 'Z') : null);
export const fmtDate = (s) => (s ? toDate(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (s) => (s ? toDate(s).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const fmtTime = (s) => (s ? toDate(s).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '');
export const ago = (s) => {
  if (!s) return '';
  const d = (Date.now() - toDate(s).getTime()) / 1000;
  if (d < 60) return 'just now';
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  if (d < 86400 * 30) return `${Math.floor(d / 86400)}d ago`;
  return fmtDate(s);
};
export const eur = (n) => (n == null ? '—' : '€' + Number(n).toLocaleString('en', { maximumFractionDigits: 0 }));
export const bytes = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
export const initials = (name = '') => name.replace(/\(.*?\)/g, '').split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
export const firstName = (name = '') => name.split(' ')[0];

const STATUS_TONE = { intake: 'blue', documents: 'amber', review: 'violet', filed: 'blue', decision: 'violet', approved: 'green', rejected: 'red', withdrawn: '' };
export function StatusBadge({ status, label }) {
  return <span className={`badge dot ${STATUS_TONE[status] ?? ''}`}>{label || status}</span>;
}
const DOC_TONE = { missing: '', uploaded: 'blue', approved: 'green', rejected: 'red' };
const DOC_LABEL = { missing: 'To upload', uploaded: 'In review', approved: 'Approved', rejected: 'Needs changes' };
export const DocBadge = ({ status }) => <span className={`badge ${DOC_TONE[status]}`}>{DOC_LABEL[status]}</span>;

export const Spinner = () => <div className="spinner" role="status" aria-label="Loading" />;
export function Empty({ icon = 'inbox', title, children }) {
  return <div className="empty"><div className="big"><Icon name={icon} size={22} /></div><h3>{title}</h3>{children}</div>;
}
export function ErrorBox({ error }) { return error ? <div className="error" role="alert">{error}</div> : null; }

export function Field({ label, hint, children }) {
  return <label className="field"><span>{label}{hint && <span className="hint"> · {hint}</span>}</span>{children}</label>;
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between mb2"><h3 className="mb0">{title}</h3><button className="btn subtle icon-only" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        {children}
      </div>
    </div>
  );
}

/** Fetch helper: const { data, error, loading, reload, setData } = useFetch('/programs') */
export function useFetch(url, deps = []) {
  const [state, set] = useState({ data: null, error: null, loading: true });
  const load = useCallback(() => {
    if (!url) return;
    set((s) => ({ ...s, loading: true }));
    api.get(url).then((data) => set({ data, error: null, loading: false })).catch((e) => set({ data: null, error: e.message, loading: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);
  useEffect(() => { load(); }, [load]);
  const setData = useCallback((d) => set((s) => ({ ...s, data: typeof d === 'function' ? d(s.data) : d })), []);
  return { ...state, reload: load, setData };
}

// Toasts
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [t, setT] = useState(null);
  const show = useCallback((msg, err = false) => { setT({ msg, err, id: Date.now() }); }, []);
  useEffect(() => { if (!t) return; const id = setTimeout(() => setT(null), 3600); return () => clearTimeout(id); }, [t]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {t && <div key={t.id} className={`toast ${t.err ? 'err' : ''}`} role="status"><Icon name={t.err ? 'alert' : 'checkCircle'} />{t.msg}</div>}
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export const minimumOf = (p) => (p.min_monthly_income_eur ? { k: 'Income from', v: `${eur(p.min_monthly_income_eur)}/mo` } : p.min_investment_eur ? { k: 'Invest from', v: eur(p.min_investment_eur) } : { k: 'Threshold', v: 'Case by case' });
/** Shortest useful form of a duration/processing string: "Consular visa: 1 year · …" → "1 year". */
export const brief = (s) => {
  const t = (s || '—').split(/[·(→,;]| then | or /)[0].replace(/^[^:]+:\s*/, '').trim();
  const m = t.match(/^(up to |about |≈ ?|~)?[\d–\-., ]+?[ -]?(working days|days|weeks|months?|years?)/i) || (t.length > 18 && t.match(/~?[\d–\-]+ (working days|days|weeks|months)/i));
  const out = (m ? m[0] : t).replace(/(\d+)-(year|month)s?$/i, (_, n, u) => `${n} ${u}${n === '1' ? '' : 's'}`);
  return out.charAt(0).toUpperCase() + out.slice(1);
};

/** Programme card with the country photo on top. `i` staggers the entrance animation. */
export function ProgramCard({ p, i = 0 }) {
  const closed = p.status === 'closed';
  const m = minimumOf(p);
  return (
    <Link to={`/programs/${p.slug}`} className={`pcard ${closed ? 'closed' : ''}`} style={{ '--i': i }}>
      <span className="pcard-img">
        <img src={programPhoto(p, 900)} alt="" loading="lazy" />
        <span className="pcard-place"><Flag code={p.country_code} size={18} />{p.country}</span>
        <span className="pcard-tag">{closed ? 'Closed to applicants' : <><Icon name={ROUTE_ICON[p.route_type]} size={13} />{ROUTE_LABELS[p.route_type]}</>}</span>
      </span>
      <span className="pcard-body">
        <span className="pcard-name">{p.name}</span>
        <span className="pcard-sum">{p.summary}</span>
        <span className="pcard-facts">
          <span><small>{m.k}</small>{m.v}</span>
          <span><small>Duration</small>{brief(p.duration)}</span>
          <span><small>Processing</small>{brief(p.processing_time)}</span>
        </span>
        <span className="pcard-go">{closed ? 'See alternatives' : 'View requirements'}<Icon name="arrowRight" size={15} /></span>
      </span>
    </Link>
  );
}
