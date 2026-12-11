import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { useFetch, Spinner, Empty, ErrorBox, Icon, Field, Modal, fmtDate, toDate, useToast } from '../../components/ui.jsx';

const today = () => new Date().toISOString().slice(0, 10);
export function dueLabel(d) {
  if (!d) return null;
  const days = Math.round((toDate(d) - toDate(today())) / 864e5);
  if (days < 0) return { t: days === -1 ? 'Yesterday' : `${-days} days overdue`, c: 'late' };
  if (days === 0) return { t: 'Today', c: 'today' };
  if (days === 1) return { t: 'Tomorrow', c: '' };
  if (days < 7) return { t: toDate(d).toLocaleDateString(undefined, { weekday: 'long' }), c: '' };
  return { t: fmtDate(d), c: '' };
}

/** One task line: checkbox, title, case link, due date, owner. */
export function TaskRow({ t, onChange, onOpen, showCase = true, showOwner = false }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const done = !!t.done_at;
  const due = dueLabel(t.due_date);
  async function toggle() {
    setBusy(true);
    try { const d = await api.patch(`/workspace/tasks/${t.id}`, { done: !done }); onChange(d.task); if (!done) toast('Task done'); } catch (e) { toast(e.message, true); } finally { setBusy(false); }
  }
  return (
    <div className={`task ${done ? 'done' : ''}`}>
      <button className="task-check" onClick={toggle} disabled={busy} aria-label={done ? `Reopen “${t.title}”` : `Mark “${t.title}” done`}>{done && <Icon name="check" size={13} stroke={2.6} />}</button>
      <button className="task-body" onClick={() => onOpen?.(t)}>
        <b>{t.title}</b>
        <span className="task-meta">
          {showCase && t.app_ref && <span><Icon name="folder" size={12} />{t.client_name} · {t.app_ref}</span>}
          {showOwner && <span><Icon name="user" size={12} />{t.assignee_name}</span>}
          {t.created_by !== t.assigned_to && !showOwner && <span>from {t.creator_name}</span>}
        </span>
      </button>
      {due && !done && <span className={`task-due ${due.c}`}>{due.t}</span>}
    </div>
  );
}

/** Add or edit a task. `fixedCase` pins it to one application. */
export function TaskForm({ task, fixedCase, team, onSaved, onClose, onDeleted }) {
  const { user } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ title: task?.title || '', notes: task?.notes || '', due_date: task?.due_date || '', assigned_to: task?.assigned_to || user.id });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const body = { ...f, assigned_to: Number(f.assigned_to) };
      const d = task ? await api.patch(`/workspace/tasks/${task.id}`, body) : await api.post('/workspace/tasks', { ...body, application_id: fixedCase || undefined });
      onSaved(d.task); toast(task ? 'Task saved' : Number(f.assigned_to) === user.id ? 'Task added' : 'Task assigned'); onClose();
    } catch (e2) { setErr(e2.message); setBusy(false); }
  }
  async function remove() {
    if (!confirm('Delete this task?')) return;
    try { await api.del(`/workspace/tasks/${task.id}`); onDeleted?.(task); onClose(); toast('Task deleted'); } catch (e2) { toast(e2.message, true); }
  }
  return (
    <Modal title={task ? 'Edit task' : 'New task'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="Task"><input className="input" autoFocus required minLength={2} maxLength={200} value={f.title} onChange={set('title')} placeholder="e.g. Chase the apostilled birth certificate" /></Field>
        <div className="grid g2">
          <Field label="Due"><input className="input" type="date" value={f.due_date} onChange={set('due_date')} /></Field>
          <Field label="Assign to">
            <select className="input" value={f.assigned_to} onChange={set('assigned_to')}>
              {(team || []).map((m) => <option key={m.id} value={m.id}>{m.id === user.id ? `Me (${m.name})` : m.name}</option>)}
            </select>
          </Field>
        </div>
        {task?.app_ref && <p className="small muted mb0"><Icon name="folder" size={13} /> {task.client_name} · <Link to={`/workspace/cases/${task.application_id}`}>{task.app_ref}</Link></p>}
        <Field label="Notes" hint="optional"><textarea className="input" rows={3} value={f.notes} onChange={set('notes')} /></Field>
        <ErrorBox error={err} />
        <div className="row between">
          {task ? <button type="button" className="btn link danger-text" onClick={remove}>Delete task</button> : <span />}
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : task ? 'Save' : 'Add task'}</button>
        </div>
      </form>
    </Modal>
  );
}

const VIEWS = [['me', 'Assigned to me'], ['delegated', 'Assigned by me'], ['team', 'Whole team']];

export default function TasksPage() {
  const [sp, setSp] = useSearchParams();
  const who = sp.get('who') || 'me';
  const status = sp.get('status') || 'open';
  const { data, error, setData } = useFetch(`/workspace/tasks?who=${who}&status=${status}`);
  const { data: team } = useFetch('/workspace/team');
  const [edit, setEdit] = useState(null);
  const set = (k, v) => { const n = new URLSearchParams(sp); n.set(k, v); setSp(n, { replace: true }); };
  const replace = (t) => setData((d) => ({ tasks: d.tasks.map((x) => (x.id === t.id ? t : x)) }));
  const tasks = data?.tasks || [];
  const groups = status === 'done' ? [['Completed in the last 30 days', tasks]] : [
    ['Overdue', tasks.filter((t) => t.due_date && t.due_date < new Date().toISOString().slice(0, 10))],
    ['Today', tasks.filter((t) => t.due_date === new Date().toISOString().slice(0, 10))],
    ['Coming up', tasks.filter((t) => t.due_date > new Date().toISOString().slice(0, 10))],
    ['No date', tasks.filter((t) => !t.due_date)],
  ];
  return (
    <>
      <div className="page-head"><div><h1>Tasks</h1><p>Your to-do list, and anything you’ve handed to a colleague.</p></div><button className="btn primary sm" onClick={() => setEdit('new')}><Icon name="plus" size={15} />New task</button></div>
      <div className="row wrap between mb2">
        <div className="wseg">{VIEWS.map(([k, l]) => <button key={k} className={who === k ? 'on' : ''} onClick={() => set('who', k)}>{l}</button>)}</div>
        <div className="wseg">{[['open', 'Open'], ['done', 'Done']].map(([k, l]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => set('status', k)}>{l}</button>)}</div>
      </div>
      <ErrorBox error={error} />
      {!data ? <Spinner /> : !tasks.length ? <div className="card"><Empty icon="checkCircle" title={status === 'done' ? 'Nothing completed yet' : 'All clear'}>{status === 'open' && 'No open tasks here.'}</Empty></div> : (
        <div className="stack" style={{ display: 'grid', gap: 20 }}>
          {groups.filter(([, l]) => l.length).map(([g, l]) => (
            <section key={g} className="card task-card">
              <div className="task-group">{g}<span>{l.length}</span></div>
              {l.map((t) => <TaskRow key={t.id} t={t} onChange={replace} onOpen={setEdit} showOwner={who !== 'me'} />)}
            </section>
          ))}
        </div>
      )}
      {edit && <TaskForm task={edit === 'new' ? null : edit} team={team?.team} onClose={() => setEdit(null)}
        onSaved={(t) => setData((d) => ({ tasks: d.tasks.some((x) => x.id === t.id) ? d.tasks.map((x) => (x.id === t.id ? t : x)) : [t, ...d.tasks] }))}
        onDeleted={(t) => setData((d) => ({ tasks: d.tasks.filter((x) => x.id !== t.id) }))} />}
    </>
  );
}
