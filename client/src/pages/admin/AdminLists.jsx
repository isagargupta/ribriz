import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useFetch, Spinner, Empty, ErrorBox, Modal, fmtDate, ago, eur, useToast, ROUTE_LABELS } from '../../components/ui.jsx';

const LEAD_TONE = { new: 'accent', contacted: 'blue', converted: 'green', closed: '' };

export function AdminLeads() {
  const [status, setStatus] = useState('');
  const { data, error, setData } = useFetch(`/admin/leads${status ? `?status=${status}` : ''}`);
  const [open, setOpen] = useState(null);
  const toast = useToast();
  async function update(l, s) {
    try { await api.patch(`/admin/leads/${l.id}`, { status: s }); setData((d) => ({ leads: d.leads.map((x) => (x.id === l.id ? { ...x, status: s } : x)) })); setOpen((o) => o && { ...o, status: s }); toast(`Lead marked ${s}`); } catch (e) { toast(e.message, true); }
  }
  return (
    <>
      <div className="page-head"><h1>Leads</h1></div>
      <div className="row wrap mb2">{['', 'new', 'contacted', 'converted', 'closed'].map((s) => <span key={s} className={`chip ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{s || 'All'}</span>)}</div>
      <ErrorBox error={error} />
      {!data ? <Spinner /> : !data.leads.length ? <div className="card"><Empty icon="inbox" title="No leads" /></div> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Received</th><th>Name</th><th>Interest</th><th>Type</th><th>Message</th><th>Owner</th><th>Status</th></tr></thead>
            <tbody>
              {data.leads.map((l) => (
                <tr key={l.id} className="click" onClick={() => setOpen(l)}>
                  <td className="nowrap small muted">{ago(l.created_at)}</td>
                  <td><b>{l.name}</b><div className="xs muted">{l.email}</div></td>
                  <td className="small">{l.interest || '—'}</td>
                  <td>{l.source === 'consultation' ? <span className="badge accent">Paid review</span> : <span className="badge">Enquiry</span>}</td>
                  <td className="small" style={{ maxWidth: 340 }}><div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.message}</div></td>
                  <td className="small">{l.owner_name || <span className="muted">Unclaimed</span>}</td>
                  <td><span className={`badge ${LEAD_TONE[l.status]}`}>{l.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)}>
          <dl className="kv small" style={{ gridTemplateColumns: '120px 1fr' }}>
            <dt>Email</dt><dd><a href={`mailto:${open.email}`}>{open.email}</a></dd>
            <dt>Phone</dt><dd>{open.phone || '—'}</dd>
            <dt>Nationality</dt><dd>{open.nationality || '—'}</dd>
            <dt>Interest</dt><dd>{open.interest ? <Link to={`/programs/${open.interest}`} target="_blank">{open.interest}</Link> : '—'}</dd>
            <dt>Preferred date</dt><dd>{open.preferred_date ? fmtDate(open.preferred_date) : '—'}</dd>
            <dt>Received</dt><dd>{fmtDate(open.created_at)}</dd>
          </dl>
          <div className="card flat mt2 small" style={{ whiteSpace: 'pre-wrap' }}>{open.message}</div>
          <div className="row wrap mt2">{['new', 'contacted', 'converted', 'closed'].map((s) => <button key={s} className={`btn sm ${open.status === s ? '' : 'ghost'}`} onClick={() => update(open, s)}>{s}</button>)}</div>
        </Modal>
      )}
    </>
  );
}

export function AdminClients() {
  const { data, error } = useFetch('/admin/clients');
  const [q, setQ] = useState('');
  const list = (data?.clients || []).filter((c) => !q || `${c.name} ${c.email} ${c.nationality}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="page-head"><h1>Clients</h1><input className="input" style={{ width: 260 }} placeholder="Search clients…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <ErrorBox error={error} />
      {!data ? <Spinner /> : !list.length ? <div className="card"><Empty icon="users" title="No clients" /></div> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Name</th><th>Email</th><th>Nationality</th><th>Phone</th><th>Applications</th><th>Joined</th></tr></thead>
            <tbody>{list.map((c) => (
              <tr key={c.id}>
                <td><b>{c.name}</b></td><td className="small"><a href={`mailto:${c.email}`}>{c.email}</a></td><td className="small">{c.nationality || '—'}</td>
                <td className="small">{c.phone || '—'}</td>
                <td>{c.applications ? <Link to={`/admin/applications?q=${encodeURIComponent(c.email)}`}>{c.applications}</Link> : 0}</td>
                <td className="small muted">{fmtDate(c.created_at)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

const WORK = { remote_employee: 'Remote employee', freelancer: 'Freelancer', business_owner: 'Business owner', founder: 'Founder', investor: 'Investor', passive: 'Passive income', skilled_offer: 'Job offer' };
export function AdminAssessments() {
  const { data, error } = useFetch('/admin/assessments');
  return (
    <>
      <div className="page-head"><div><h1>Eligibility assessments</h1><p className="muted mb0">Every check taken on the site — warm leads for follow-up.</p></div></div>
      <ErrorBox error={error} />
      {!data ? <Spinner /> : !data.assessments.length ? <div className="card"><Empty icon="compass" title="No assessments yet" /></div> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>When</th><th>Who</th><th>Profile</th><th>Income</th><th>Capital</th><th>Family</th><th>Top matches</th></tr></thead>
            <tbody>{data.assessments.map((s) => (
              <tr key={s.id}>
                <td className="small muted nowrap">{ago(s.created_at)}</td>
                <td className="small">{s.user_name || s.email || <span className="muted">Anonymous</span>}</td>
                <td className="small">{WORK[s.answers.workType]}{s.answers.citizenship === 'eu' ? ' · EU' : ''}</td>
                <td className="small">{s.answers.monthlyIncome ? `${eur(s.answers.monthlyIncome)}/mo` : '—'}</td>
                <td className="small">{s.answers.capital ? eur(s.answers.capital) : '—'}</td>
                <td className="small">{s.answers.dependents || 0}</td>
                <td className="small">{s.top_matches.length ? s.top_matches.map((m) => <div key={m.slug}><Link to={`/programs/${m.slug}`}>{m.slug}</Link> <span className="muted">({m.score})</span></div>) : <span className="muted">No match</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p className="xs muted mt2">Route types: {Object.values(ROUTE_LABELS).join(' · ')}</p>
    </>
  );
}
