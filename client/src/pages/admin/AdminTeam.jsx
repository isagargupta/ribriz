import { useState } from 'react';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { useFetch, Spinner, ErrorBox, Modal, Field, Icon, fmtDate, initials, useToast } from '../../components/ui.jsx';

/** Admin: create employee accounts, change roles, hand over work and deactivate people who leave. */
export default function AdminTeam() {
  const { user } = useAuth();
  const { data, error, setData } = useFetch('/admin/team');
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState(null);
  const [link, setLink] = useState(null);
  const toast = useToast();
  const put = (m) => setData((d) => ({ team: d.team.some((x) => x.id === m.id) ? d.team.map((x) => (x.id === m.id ? m : x)) : [...d.team, m] }));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Spinner />;
  const active = data.team.filter((m) => m.active);

  async function resend(m) {
    try { const d = await api.post(`/admin/team/${m.id}/invite`); setLink({ name: m.name, url: d.inviteUrl }); put({ ...m, invite_pending: new Date().toISOString() }); } catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <div className="page-head"><div><h1>Team</h1><p>Employees sign in to the workspace and see only the cases assigned to them. Admins see everything.</p></div><button className="btn primary sm" onClick={() => setAdding(true)}><Icon name="plus" size={15} />Add employee</button></div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Name</th><th>Role</th><th>Open cases</th><th>Open tasks</th><th>Status</th><th>Added</th><th /></tr></thead>
          <tbody>
            {data.team.map((m) => (
              <tr key={m.id} className={m.active ? '' : 'muted-row'}>
                <td><span className="row tight"><span className="avatar sm">{initials(m.name)}</span><span><b>{m.name}</b>{m.id === user.id && <span className="xs muted"> (you)</span>}<div className="xs muted">{m.email}{m.job_title ? ` · ${m.job_title}` : ''}</div></span></span></td>
                <td>{m.role === 'admin' ? <span className="badge accent">Admin</span> : <span className="badge">Employee</span>}</td>
                <td className="small">{m.open_cases}</td>
                <td className="small">{m.open_tasks}</td>
                <td>{!m.active ? <span className="badge">Deactivated</span> : m.invite_pending ? <span className="badge amber">Invite sent</span> : <span className="badge green">Active</span>}</td>
                <td className="small muted nowrap">{fmtDate(m.created_at)}</td>
                <td className="nowrap right">
                  {m.active && m.invite_pending && <button className="btn link sm" onClick={() => resend(m)}>Resend invite</button>}
                  <button className="btn ghost sm" onClick={() => setEdit(m)}>Manage</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adding && <AddMember onClose={() => setAdding(false)} onAdded={(m, url) => { put(m); setLink({ name: m.name, url }); }} />}
      {edit && <EditMember m={edit} team={active} self={edit.id === user.id} onClose={() => setEdit(null)} onSaved={(m) => { put(m); setEdit(m); }} />}
      {link && (
        <Modal title="Invitation sent" onClose={() => setLink(null)}>
          <p className="small">We emailed {link.name} a link to set their password. It works once and expires in 7 days.</p>
          <p className="small muted">If email isn’t set up yet, send them this link yourself:</p>
          <div className="row tight"><input className="input grow mono xs" readOnly value={link.url} onFocus={(e) => e.target.select()} /><button className="btn sm" onClick={() => { navigator.clipboard?.writeText(link.url); toast('Link copied'); }}>Copy</button></div>
        </Modal>
      )}
    </>
  );
}

function AddMember({ onClose, onAdded }) {
  const [f, setF] = useState({ name: '', email: '', job_title: '', role: 'staff' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const d = await api.post('/admin/team', f); onAdded(d.member, d.inviteUrl); onClose(); } catch (e2) { setErr(e2.message); setBusy(false); }
  }
  return (
    <Modal title="Add an employee" onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="grid g2">
          <Field label="Full name"><input className="input" required autoFocus value={f.name} onChange={set('name')} /></Field>
          <Field label="Work email"><input className="input" type="email" required value={f.email} onChange={set('email')} /></Field>
          <Field label="Job title" hint="optional"><input className="input" value={f.job_title} onChange={set('job_title')} placeholder="e.g. Case Manager" /></Field>
          <Field label="Access">
            <select className="input" value={f.role} onChange={set('role')}>
              <option value="staff">Employee — own cases, tasks and leads</option>
              <option value="admin">Admin — everything, including settings</option>
            </select>
          </Field>
        </div>
        <p className="xs muted mb0">They’ll get an email with a link to choose their own password. You never see or set it.</p>
        <ErrorBox error={err} />
        <div className="row end"><button className="btn primary" disabled={busy}>{busy ? 'Adding…' : 'Add and send invite'}</button></div>
      </form>
    </Modal>
  );
}

function EditMember({ m, team, self, onClose, onSaved }) {
  const [f, setF] = useState({ name: m.name, job_title: m.job_title || '', role: m.role });
  const [to, setTo] = useState('');
  const [err, setErr] = useState('');
  const toast = useToast();
  const others = team.filter((x) => x.id !== m.id);
  async function patch(body, msg) {
    setErr('');
    try { const d = await api.patch(`/admin/team/${m.id}`, body); onSaved(d.member); toast(msg); return true; } catch (e) { setErr(e.message); return false; }
  }
  return (
    <Modal title={m.name} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); patch(f, 'Saved'); }}>
        <div className="grid g2">
          <Field label="Full name"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Job title"><input className="input" value={f.job_title} onChange={(e) => setF({ ...f, job_title: e.target.value })} /></Field>
        </div>
        <Field label="Access">
          <select className="input" value={f.role} disabled={self} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="staff">Employee</option><option value="admin">Admin</option>
          </select>
        </Field>
        <div className="row end"><button className="btn">Save details</button></div>
      </form>
      {m.active && !self && <>
        <div className="divider" />
        <h4 className="mb1">Hand over work</h4>
        <p className="small muted">Moves {m.open_cases} open case{m.open_cases === 1 ? '' : 's'}, open tasks and active leads to a colleague. Clients see the new case manager.</p>
        <div className="row tight">
          <select className="input grow" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">Choose a colleague…</option>
            {others.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.open_cases} cases)</option>)}
          </select>
          <button className="btn" disabled={!to} onClick={async () => { if (await patch({ reassign_to: Number(to) }, 'Work handed over')) setTo(''); }}>Move</button>
        </div>
        <div className="divider" />
        <div className="row between">
          <div><h4 className="mb0">Deactivate</h4><p className="xs muted mb0">Signs them out everywhere. Their history stays on each case.</p></div>
          <button className="btn danger sm" onClick={() => confirm(`Deactivate ${m.name}? They will be signed out and can no longer sign in.`) && patch({ active: false }, `${m.name} deactivated`)}>Deactivate</button>
        </div>
      </>}
      {!m.active && <><div className="divider" /><div className="row between"><span className="small muted">This account is deactivated.</span><button className="btn sm" onClick={() => patch({ active: true }, `${m.name} reactivated`)}>Reactivate</button></div></>}
      <ErrorBox error={err} />
    </Modal>
  );
}
