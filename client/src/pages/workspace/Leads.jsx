import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { useFetch, Spinner, Empty, ErrorBox, Modal, Icon, Field, fmtDate, ago, useToast } from '../../components/ui.jsx';

const TONE = { new: 'accent', contacted: 'blue', converted: 'green', closed: '' };
const VIEWS = [['mine', 'My leads'], ['unclaimed', 'Unclaimed'], ['all', 'All leads']];

export default function Leads() {
  const [sp, setSp] = useSearchParams();
  const view = sp.get('view') || 'mine';
  const { user } = useAuth();
  const { data, error, setData, reload } = useFetch(`/workspace/leads?view=${view}`);
  const { data: team } = useFetch('/workspace/team');
  const [open, setOpen] = useState(null);
  const [notes, setNotes] = useState('');
  const toast = useToast();
  const show = (l) => { setOpen(l); setNotes(l.notes || ''); };

  async function update(l, body, msg) {
    try {
      const { lead } = await api.patch(`/workspace/leads/${l.id}`, body);
      setData((d) => ({ leads: d.leads.map((x) => (x.id === lead.id ? lead : x)) }));
      setOpen((o) => o && lead); toast(msg);
    } catch (e) { toast(e.message, true); }
  }
  const mine = open && open.assigned_to === user.id;
  const canEdit = mine || user.role === 'admin';

  return (
    <>
      <div className="page-head"><div><h1>Leads</h1><p>Enquiries from the website. Claim one to take it on, then log each contact.</p></div></div>
      <div className="wseg mb2">{VIEWS.map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => { setSp({ view: k }, { replace: true }); }}>{l}</button>)}</div>
      <ErrorBox error={error} />
      {!data ? <Spinner /> : !data.leads.length ? <div className="card"><Empty icon="inbox" title={view === 'unclaimed' ? 'No unclaimed leads' : 'No leads here'}>{view === 'mine' && <>Pick one up from <Link to="?view=unclaimed">Unclaimed</Link>.</>}</Empty></div> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Received</th><th>Name</th><th>Interest</th><th>Message</th><th>Owner</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.leads.map((l) => (
                <tr key={l.id} className="click" onClick={() => show(l)}>
                  <td className="nowrap small muted">{ago(l.created_at)}</td>
                  <td><b>{l.name}</b><div className="xs muted">{l.email}</div></td>
                  <td className="small">{l.interest || '—'}{l.source === 'consultation' && <div><span className="badge accent">Consultation</span></div>}</td>
                  <td className="small" style={{ maxWidth: 320 }}><div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.message}</div></td>
                  <td className="small">{l.owner_name || <span className="muted">—</span>}</td>
                  <td><span className={`badge ${TONE[l.status]}`}>{l.status}</span></td>
                  <td onClick={(e) => e.stopPropagation()}>{!l.assigned_to && <button className="btn sm" onClick={() => update(l, { claim: true }, 'Lead claimed — it’s in My leads')}>Claim</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <Modal title={open.name} onClose={() => { setOpen(null); if (view !== 'all') reload(); }}>
          <dl className="kv small" style={{ gridTemplateColumns: '120px 1fr' }}>
            <dt>Email</dt><dd><a href={`mailto:${open.email}`}>{open.email}</a></dd>
            <dt>Phone</dt><dd>{open.phone || '—'}</dd>
            <dt>Nationality</dt><dd>{open.nationality || '—'}</dd>
            <dt>Interest</dt><dd>{open.interest ? <Link to={`/programs/${open.interest}`} target="_blank">{open.interest}</Link> : '—'}</dd>
            <dt>Preferred date</dt><dd>{open.preferred_date ? fmtDate(open.preferred_date) : '—'}</dd>
            <dt>Received</dt><dd>{fmtDate(open.created_at)}</dd>
            <dt>Owner</dt><dd>
              {user.role === 'admin' ? (
                <select className="input" value={open.assigned_to || ''} onChange={(e) => update(open, { assigned_to: e.target.value ? Number(e.target.value) : null }, 'Owner updated')}>
                  <option value="">Unclaimed</option>
                  {team?.team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              ) : open.owner_name || 'Unclaimed'}
            </dd>
          </dl>
          <div className="card flat mt2 small" style={{ whiteSpace: 'pre-wrap' }}>{open.message}</div>
          {!open.assigned_to && <button className="btn primary block mt2" onClick={() => update(open, { claim: true }, 'Lead claimed')}><Icon name="user" size={15} />Claim this lead</button>}
          {open.assigned_to && !canEdit && <p className="small muted mt2 mb0">{open.owner_name} is handling this lead.</p>}
          {canEdit && <>
            <div className="row wrap mt2">{['new', 'contacted', 'converted', 'closed'].map((s) => <button key={s} className={`btn sm ${open.status === s ? '' : 'ghost'}`} onClick={() => update(open, { status: s }, `Marked ${s}`)}>{s}</button>)}</div>
            <Field label="Notes" hint="only visible to the team"><textarea className="input mt1" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Calls, emails, what they need next…" /></Field>
            {notes !== (open.notes || '') && <button className="btn sm mt1" onClick={() => update(open, { notes }, 'Notes saved')}>Save notes</button>}
          </>}
        </Modal>
      )}
    </>
  );
}
