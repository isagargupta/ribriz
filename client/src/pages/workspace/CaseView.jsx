import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { useFetch, Spinner, ErrorBox, StatusBadge, Field, fmtDate, eur, useToast, Icon, Flag } from '../../components/ui.jsx';
import { Tracker, DocumentsPanel, MessagesPanel, Timeline } from '../../components/CasePanels.jsx';
import { TaskRow, TaskForm } from './Tasks.jsx';

/** One case, as the team sees it. Used by the employee workspace and the admin console. */
export default function CaseView({ base = '/workspace/cases', backLabel = 'My cases' }) {
  const { id } = useParams();
  const { meta, user } = useAuth();
  const { data, error, setData } = useFetch(`/cases/${id}`);
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [tab, setTab] = useState(sp.get('tab') || 'documents');
  const [status, setStatus] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const [note, setNote] = useState('');
  const [task, setTask] = useState(null);
  const toast = useToast();
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Spinner />;
  const a = data.application;
  const team = data.team || [];
  const update = (d) => setData((old) => ({ ...old, ...d }));
  const pending = data.documents.filter((d) => d.status === 'uploaded').length;
  const openTasks = data.tasks.filter((t) => !t.done_at);
  const setTasks = (fn) => setData((d) => ({ ...d, tasks: fn(d.tasks) }));

  async function patch(body, msg) {
    try {
      const d = await api.patch(`/cases/${a.id}`, body);
      if (d.handedOver) { toast(msg); nav(base, { replace: true }); return true; }
      update(d); toast(msg); return true;
    } catch (e) { toast(e.message, true); return false; }
  }
  function reassign(e) {
    const to = Number(e.target.value);
    const who = team.find((m) => m.id === to)?.name;
    if (user.role !== 'admin' && to !== user.id && !confirm(`Hand this case to ${who}? It will leave your workspace.`)) { e.target.value = a.assigned_to; return; }
    patch({ assigned_to: to }, `Case handed to ${who}`);
  }

  return (
    <>
      <Link to={base} className="small muted row tight"><Icon name="arrowLeft" size={15} />{backLabel}</Link>
      <div className="page-head mt1">
        <div>
          <div className="row wrap"><Flag code={a.country_code} size={30} /><h1>{a.client_name}</h1><StatusBadge status={a.status} label={a.status_label} /></div>
          <div className="small muted mt1">{a.ref} · {a.program_name} · opened {fmtDate(a.created_at)}</div>
        </div>
        <button className="btn ghost sm" onClick={() => setTask('new')}><Icon name="plus" size={15} />Add task</button>
      </div>

      <div className="layout-side">
        <div>
          <div className="card mb3"><Tracker status={a.status} /></div>
          <div className="tabs">
            {[['documents', 'Documents', pending], ['messages', 'Messages', 0], ['tasks', 'Tasks', openTasks.length], ['activity', 'Activity & notes', 0]].map(([k, l, c]) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}{c > 0 && <span className="count">{c}</span>}</button>
            ))}
          </div>
          {tab === 'documents' && <DocumentsPanel data={data} onChange={update} admin />}
          {tab === 'messages' && <MessagesPanel data={data} onChange={update} height={600} />}
          {tab === 'tasks' && (
            <div className="card task-card">
              <div className="task-group">Internal tasks for this case<span>{openTasks.length} open</span></div>
              {!data.tasks.length && <p className="small muted" style={{ padding: '6px 4px 10px' }}>No tasks yet. Tasks are only visible to the team.</p>}
              {data.tasks.map((t) => <TaskRow key={t.id} t={t} showCase={false} showOwner onOpen={setTask} onChange={(x) => setTasks((l) => l.map((y) => (y.id === x.id ? x : y)))} />)}
              <button className="btn link sm mt1" onClick={() => setTask('new')}><Icon name="plus" size={14} />Add a task</button>
            </div>
          )}
          {tab === 'activity' && (
            <div className="card">
              <form className="row top mb3" onSubmit={async (e) => { e.preventDefault(); if (note.trim() && await patch({ note }, 'Note added')) setNote(''); }}>
                <textarea className="input grow" rows={2} placeholder="Add an internal note (only the team can see this)…" value={note} onChange={(e) => setNote(e.target.value)} />
                <button className="btn" disabled={!note.trim()}>Add note</button>
              </form>
              <Timeline events={data.events} />
            </div>
          )}
        </div>

        <aside className="sticky stack">
          <div className="card form">
            <h3 className="mb0">Case status</h3>
            <select className="input" value={status ?? a.status} onChange={(e) => setStatus(e.target.value)}>
              {meta?.statuses.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            {status && status !== a.status && <>
              <input className="input" placeholder="Note for client (optional)" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} />
              <button className="btn accent" onClick={async () => { if (await patch({ status, statusNote }, 'Status updated')) { setStatus(null); setStatusNote(''); } }}>Update status</button>
            </>}
            <Field label="Case manager">
              <select className="input" value={a.assigned_to || ''} onChange={reassign}>
                <option value="" disabled>Unassigned</option>
                {team.map((m) => <option key={m.id} value={m.id}>{m.name}{m.job_title ? ` — ${m.job_title}` : ''}</option>)}
              </select>
            </Field>
            <Field label="Target date"><input className="input" type="date" defaultValue={a.target_date || ''} onBlur={(e) => e.target.value !== (a.target_date || '') && patch({ target_date: e.target.value }, 'Target date saved')} /></Field>
          </div>
          {openTasks.length > 0 && tab !== 'tasks' && (
            <div className="card task-card">
              <div className="task-group">Open tasks<span>{openTasks.length}</span></div>
              {openTasks.slice(0, 4).map((t) => <TaskRow key={t.id} t={t} showCase={false} showOwner onOpen={setTask} onChange={(x) => setTasks((l) => l.map((y) => (y.id === x.id ? x : y)))} />)}
            </div>
          )}
          <div className="card">
            <h3>Client</h3>
            <dl className="kv small" style={{ gridTemplateColumns: '100px 1fr' }}>
              <dt>Email</dt><dd><a href={`mailto:${a.client_email}`}>{a.client_email}</a></dd>
              <dt>Phone</dt><dd>{a.client_phone || '—'}</dd>
              <dt>Nationality</dt><dd>{a.client_nationality || '—'}</dd>
              <dt>Dependents</dt><dd>{a.dependents}</dd>
              <dt>Income</dt><dd>{a.monthly_income_eur ? `${eur(a.monthly_income_eur)}/mo` : '—'}</dd>
              <dt>Work type</dt><dd>{a.employment_type?.replace('_', ' ') || '—'}</dd>
            </dl>
            {a.client_notes && <><div className="divider" /><div className="small"><b>Client notes:</b><p className="muted mb0" style={{ whiteSpace: 'pre-wrap' }}>{a.client_notes}</p></div></>}
            <div className="divider" />
            <Link to={`/programs/${a.program_slug}`} target="_blank" className="small">Program page <Icon name="external" size={13} /></Link>
          </div>
        </aside>
      </div>
      {task && <TaskForm task={task === 'new' ? null : task} fixedCase={a.id} team={team} onClose={() => setTask(null)}
        onSaved={(t) => setTasks((l) => (l.some((x) => x.id === t.id) ? l.map((x) => (x.id === t.id ? t : x)) : [...l, t]))}
        onDeleted={(t) => setTasks((l) => l.filter((x) => x.id !== t.id))} />}
    </>
  );
}
