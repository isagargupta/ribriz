import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth.jsx';
import { useFetch, Spinner, Empty, ErrorBox, StatusBadge, ago, fmtDate, Flag } from '../../components/ui.jsx';

/**
 * Case list. In the workspace it shows the signed-in member's own cases;
 * in the admin console (`all`) it shows every case with a case-manager filter.
 */
export default function Cases({ base = '/workspace/cases', all = false }) {
  const [sp, setSp] = useSearchParams();
  const { meta } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState(sp.get('q') || '');
  const status = sp.get('status') ?? 'open';
  const qs = new URLSearchParams();
  for (const k of ['q', 'attention', 'manager']) if (sp.get(k)) qs.set(k, sp.get(k));
  if (status) qs.set('status', status);
  if (!all) qs.set('scope', 'mine');
  const { data, error } = useFetch(`/cases?${qs}`);
  const { data: team } = useFetch(all ? '/workspace/team' : null);
  const set = (k, v) => { const n = new URLSearchParams(sp); v || k === 'status' ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };

  return (
    <>
      <div className="page-head"><div><h1>{all ? 'Applications' : 'My cases'}</h1>{!all && <p>Every application you are the case manager for.</p>}</div></div>
      <div className="row wrap mb2">
        <form onSubmit={(e) => { e.preventDefault(); set('q', q); }} className="row"><input className="input" style={{ width: 260 }} placeholder="Search ref, client, program…" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn ghost">Search</button></form>
        <select className="input" style={{ width: 220 }} value={status} onChange={(e) => set('status', e.target.value)}>
          <option value="open">All open cases</option>
          <option value="">Every status</option>
          {meta?.statuses.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        {all && (
          <select className="input" style={{ width: 200 }} value={sp.get('manager') || ''} onChange={(e) => set('manager', e.target.value)}>
            <option value="">Any case manager</option>
            {team?.team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        )}
        <label className="check small"><input type="checkbox" checked={sp.get('attention') === '1'} onChange={(e) => set('attention', e.target.checked ? '1' : '')} /> Needs attention only</label>
      </div>
      <ErrorBox error={error} />
      {!data ? <Spinner /> : !data.applications.length ? <div className="card"><Empty icon="folder" title="No cases found">{!all && status === 'open' && 'New applications are shared out across the team automatically.'}</Empty></div> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Ref</th><th>Client</th><th>Program</th><th>Status</th><th>Docs</th><th>Flags</th>{all ? <th>Manager</th> : <th>Target</th>}<th>Updated</th></tr></thead>
            <tbody>
              {data.applications.map((a) => (
                <tr key={a.id} className="click" onClick={() => nav(`${base}/${a.id}`)}>
                  <td className="nowrap"><b>{a.ref}</b></td>
                  <td><div>{a.client_name}</div><div className="xs muted">{a.client_email}</div></td>
                  <td><span className="row tight"><Flag code={a.country_code} size={16} />{a.program_name}</span>{a.dependents ? <div className="xs muted">+{a.dependents} dependent{a.dependents > 1 ? 's' : ''}</div> : null}</td>
                  <td><StatusBadge status={a.status} label={a.status_label} /></td>
                  <td className="nowrap small">{a.docs_approved}/{a.docs_total}</td>
                  <td className="nowrap">
                    {a.docs_pending > 0 && <span className="badge blue">{a.docs_pending} to review</span>} {a.unread > 0 && <span className="badge accent">{a.unread} msg</span>} {a.open_tasks > 0 && <span className="badge">{a.open_tasks} task{a.open_tasks > 1 ? 's' : ''}</span>}
                  </td>
                  {all ? <td className="small">{a.manager_name || '—'}</td> : <td className="small nowrap">{a.target_date ? fmtDate(a.target_date) : '—'}</td>}
                  <td className="small nowrap muted">{ago(a.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
