import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Icon, Empty, Modal, ErrorBox, Field, fmtDate, fmtDateTime, fmtTime, ago, bytes, initials, firstName, useToast, toDate } from './ui.jsx';

export const FLOW = ['intake', 'documents', 'review', 'filed', 'decision', 'approved'];
export const FLOW_LABELS = { intake: 'Intake', documents: 'Documents', review: 'Final review', filed: 'Filed', decision: 'Decision', approved: 'Approved' };
export const FLOW_DETAIL = {
  intake: 'We confirm you qualify and set up your checklist.',
  documents: 'You upload your documents; we review each one.',
  review: 'We prepare forms and run a final consistency check.',
  filed: 'Your application is submitted to the authorities.',
  decision: 'The authorities assess your file.',
  approved: 'Visa granted — we help you collect your card.',
};
const CLOSED = ['approved', 'rejected', 'withdrawn'];

export function Tracker({ status }) {
  const idx = FLOW.indexOf(status);
  if (idx < 0) return <div className="notice row"><Icon name="info" />This application is <b>{status}</b>.</div>;
  return (
    <div className="tracker" aria-label={`Stage ${idx + 1} of ${FLOW.length}: ${FLOW_LABELS[status]}`}>
      {FLOW.map((s, i) => (
        <div key={s} className={i < idx || status === 'approved' ? 'done' : i === idx ? 'cur' : ''}>
          <div className="bar" /><div className="lbl">{(i < idx || status === 'approved') && <Icon name="check" size={12} stroke={2.6} />}{FLOW_LABELS[s]}</div>
        </div>
      ))}
    </div>
  );
}

export function StageList({ status, events = [] }) {
  const idx = FLOW.indexOf(status);
  const when = (s) => events.find((e) => e.type === 'status' && e.message.toLowerCase().includes(FLOW_LABELS[s].toLowerCase()))?.created_at;
  return (
    <ul className="stage-list">
      {FLOW.map((s, i) => {
        const done = i < idx || status === 'approved';
        const cur = i === idx && status !== 'approved';
        const at = done ? when(s) : null;
        return (
          <li key={s} className={done ? 'done' : cur ? 'cur' : ''}>
            <span className="dot">{done ? <Icon name="check" size={14} stroke={2.6} /> : i + 1}</span>
            <div><b>{FLOW_LABELS[s]}{cur && <span className="badge amber" style={{ marginLeft: 8 }}>Current</span>}</b><small>{at ? `Completed ${fmtDate(at)}` : FLOW_DETAIL[s]}</small></div>
          </li>
        );
      })}
    </ul>
  );
}

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.heic,.webp,.doc,.docx';
const DOC_ICON = { approved: 'checkCircle', rejected: 'alert', uploaded: 'clock', missing: 'file' };

function DocRow({ d, base, admin, closed, busy, onUpload, onRemove, onReview, onApprove }) {
  const input = useRef();
  const [drag, setDrag] = useState(false);
  const canUpload = !closed && d.status !== 'approved';
  const dropProps = canUpload ? {
    onDragOver: (e) => { e.preventDefault(); setDrag(true); },
    onDragLeave: () => setDrag(false),
    onDrop: (e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) onUpload(d, f); },
  } : {};
  return (
    <div className={`doc ${drag ? 'drag' : ''}`} {...dropProps}>
      <div className={`ic ${d.status}`}><Icon name={DOC_ICON[d.status]} size={19} /></div>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row wrap tight"><span className="title">{d.label}</span>{!d.required && <span className="badge">Optional</span>}</div>
        {d.hint && <div className="hint">{d.hint}</div>}
        {d.status === 'rejected' && d.reviewer_note && <div className="note"><Icon name="message" size={15} /><span><b>Your advisor:</b> {d.reviewer_note}</span></div>}
        {d.status !== 'rejected' && d.reviewer_note && admin && <div className="hint">Note: {d.reviewer_note}</div>}
        {d.original_name && (
          <div className="file">
            <a href={`/api${base}/${d.id}/file`} target="_blank" rel="noreferrer"><Icon name="paperclip" size={14} />{d.original_name}</a>
            <span className="muted">{bytes(d.size)} · {ago(d.uploaded_at)}</span>
            <a className="muted" href={`/api${base}/${d.id}/file?download=1`} aria-label={`Download ${d.label}`}><Icon name="download" size={14} />Download</a>
            {(admin || d.status !== 'approved') && !closed && <button className="btn link xs" onClick={() => onRemove(d)}>Remove</button>}
          </div>
        )}
      </div>
      <div className="actions">
        {admin && d.status === 'uploaded' && <>
          <button className="btn green sm" onClick={() => onApprove(d)}><Icon name="check" size={15} />Approve</button>
          <button className="btn ghost sm" onClick={() => onReview(d)}>Request changes</button>
        </>}
        {admin && d.status === 'approved' && <button className="btn ghost sm" onClick={() => onReview(d)}>Reopen</button>}
        {canUpload && <>
          <input ref={input} type="file" hidden accept={ACCEPT} onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onUpload(d, f); }} />
          <button className={`btn sm ${!admin && (d.status === 'missing' || d.status === 'rejected') ? 'primary' : 'ghost'}`} disabled={busy} onClick={() => input.current.click()}>
            <Icon name="upload" size={15} />{busy ? 'Uploading…' : d.original_name ? 'Replace' : 'Upload'}
          </button>
        </>}
        {!admin && d.status === 'approved' && <span className="badge green"><Icon name="check" size={12} stroke={2.6} />Approved</span>}
      </div>
    </div>
  );
}

export function DocumentsPanel({ data, onChange, admin = false }) {
  const { application: app, documents } = data;
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [review, setReview] = useState(null);
  const [adding, setAdding] = useState(false);
  const closed = CLOSED.includes(app.status);
  const base = `/applications/${app.id}/documents`;

  async function upload(doc, file) {
    if (file.size > 15 * 1024 * 1024) return toast('That file is over 15 MB. Try compressing it or scanning at a lower resolution.', true);
    setBusy(doc.id);
    const fd = new FormData(); fd.append('file', file);
    try { onChange(await api.post(`${base}/${doc.id}`, fd)); toast(`${doc.label} uploaded — we’ll review it shortly`); } catch (e) { toast(e.message, true); } finally { setBusy(null); }
  }
  async function remove(doc) {
    if (!confirm(`Remove the file for “${doc.label}”?`)) return;
    try { onChange(await api.del(`${base}/${doc.id}/file`)); } catch (e) { toast(e.message, true); }
  }
  async function setStatus(doc, status, note) {
    try { onChange(await api.patch(`/cases/${app.id}/documents/${doc.id}`, { status, note })); setReview(null); toast(status === 'approved' ? `${doc.label} approved` : status === 'rejected' ? 'Changes requested — client notified' : 'Document reopened'); } catch (e) { toast(e.message, true); }
  }

  const required = documents.filter((d) => d.required);
  const approved = required.filter((d) => d.status === 'approved').length;
  const groups = admin
    ? [['To review', 'clock', documents.filter((d) => d.status === 'uploaded')], ['Waiting on client', 'file', documents.filter((d) => ['missing', 'rejected'].includes(d.status))], ['Approved', 'checkCircle', documents.filter((d) => d.status === 'approved')]]
    : [['Needs your attention', 'alert', documents.filter((d) => d.required && ['missing', 'rejected'].includes(d.status))], ['With your advisor for review', 'clock', documents.filter((d) => d.status === 'uploaded')], ['Optional — only if it applies to you', 'file', documents.filter((d) => !d.required && ['missing', 'rejected'].includes(d.status))], ['Approved', 'checkCircle', documents.filter((d) => d.status === 'approved')]];

  return (
    <div>
      <div className="card mb3">
        <div className="row wrap" style={{ gap: 20 }}>
          <div className="ring" style={{ '--p': data.progress }}><span>{data.progress}%</span></div>
          <div className="grow" style={{ minWidth: 220 }}>
            <h3 className="mb0">{approved} of {required.length} required documents approved</h3>
            <p className="small muted mb0 mt1">{admin ? 'Approve each file or tell the client exactly what to fix.' : 'Drag a file onto any row, or use Upload. PDF, JPG, PNG, HEIC or Word, up to 15 MB. Scan every page.'}</p>
          </div>
          {!closed && <button className="btn ghost sm" onClick={() => setAdding(true)}><Icon name="plus" size={15} />{admin ? 'Request a document' : 'Add another document'}</button>}
        </div>
      </div>
      {groups.map(([title, icon, list]) => !!list.length && (
        <section key={title} className="doc-group">
          <div className="doc-group-head"><Icon name={icon} size={17} className="faint" />{title}<span className="badge">{list.length}</span></div>
          {list.map((d) => <DocRow key={d.id} d={d} base={base} admin={admin} closed={closed} busy={busy === d.id} onUpload={upload} onRemove={remove} onReview={setReview} onApprove={(x) => setStatus(x, 'approved')} />)}
        </section>
      ))}
      {!documents.length && <div className="card"><Empty icon="files" title="No documents yet">Your checklist appears here once your advisor sets up the case.</Empty></div>}
      {!admin && <p className="xs muted row tight"><Icon name="lock" size={13} />Files are stored privately and only visible to you and your case team.</p>}
      {review && <RejectModal doc={review} reopen={review.status === 'approved'} onClose={() => setReview(null)} onSubmit={(note) => setStatus(review, 'rejected', note)} />}
      {adding && <AddDocModal onClose={() => setAdding(false)} onSubmit={async (label, hint) => { onChange(await api.post(base, { label, hint })); setAdding(false); }} />}
    </div>
  );
}

function RejectModal({ doc, reopen, onClose, onSubmit }) {
  const [note, setNote] = useState(doc.reviewer_note || '');
  return (
    <Modal title={`${reopen ? 'Reopen' : 'Request changes'} — ${doc.label}`} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); onSubmit(note); }}>
        <Field label="What needs fixing?" hint="the client sees this"><textarea className="input" required value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. The statement must show your name and cover the last 3 full months." /></Field>
        <div className="row end"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn danger">{reopen ? 'Reopen' : 'Request changes'}</button></div>
      </form>
    </Modal>
  );
}
function AddDocModal({ onClose, onSubmit }) {
  const [label, setLabel] = useState('');
  const [hint, setHint] = useState('');
  const [err, setErr] = useState('');
  return (
    <Modal title="Add a document" onClose={onClose}>
      <form className="form" onSubmit={async (e) => { e.preventDefault(); try { await onSubmit(label, hint); } catch (e2) { setErr(e2.message); } }}>
        <Field label="Document name"><input className="input" required value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Marriage certificate translation" /></Field>
        <Field label="Notes" hint="optional"><input className="input" value={hint} onChange={(e) => setHint(e.target.value)} /></Field>
        <ErrorBox error={err} />
        <div className="row end"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn">Add to checklist</button></div>
      </form>
    </Modal>
  );
}

const SUGGESTIONS = ['What’s the next step for me?', 'Does my bank statement need to be translated?', 'How long until my application is filed?', 'Can I book a call this week?'];
const dayLabel = (s) => {
  const d = toDate(s); const t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return fmtDate(s);
};

export function MessagesPanel({ data, onChange, height }) {
  const { user } = useAuth();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const thread = useRef();
  const ta = useRef();
  const app = data.application;
  const staff = user.role === 'admin' || user.role === 'staff';
  const other = staff ? app.client_name : app.manager_name;
  useEffect(() => { const el = thread.current; if (el) el.scrollTop = el.scrollHeight; }, [data.messages.length]);
  useEffect(() => { const el = ta.current; if (!el) return; el.style.height = '44px'; el.style.height = Math.min(el.scrollHeight, 160) + 'px'; }, [body]);

  async function send(e) {
    e?.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    try { onChange(await api.post(`/applications/${app.id}/messages`, { body })); setBody(''); } catch (e2) { toast(e2.message, true); } finally { setBusy(false); }
  }
  let lastDay = '';
  return (
    <div className="chat" style={height ? { height } : undefined}>
      <div className="chat-head">
        <div className="avatar">{other ? initials(other) : <Icon name="user" size={18} />}</div>
        <div className="grow" style={{ minWidth: 0 }}>
          <b style={{ display: 'block' }}>{other || 'Your case team'}</b>
          <span className="xs muted">{staff ? `Client · ${app.ref}` : app.manager_name ? 'Your case manager · replies within 1 business day' : 'A case manager is being assigned'}</span>
        </div>
        {!staff && <span className="row tight xs muted"><span className="online" />Mon–Fri, 9–18 CET</span>}
      </div>
      <div className="thread" ref={thread}>
        {!data.messages.length && <Empty icon="message" title={staff ? 'No messages yet' : 'Ask us anything'}>{staff ? 'Start the conversation with the client.' : 'Questions about documents, timing or the next step — your case manager reads every message.'}</Empty>}
        {data.messages.map((m) => {
          const mine = m.sender_id === user.id;
          const day = dayLabel(m.created_at);
          const sep = day !== lastDay; lastDay = day;
          return (
            <div key={m.id} style={{ display: 'contents' }}>
              {sep && <div className="day-sep"><span>{day}</span></div>}
              <div className={`msg-row ${mine ? 'mine' : 'theirs'}`}>
                {!mine && <div className="avatar sm">{initials(m.sender_name)}</div>}
                <div>
                  <div className="msg">{m.body}</div>
                  <div className="msg-meta">{mine ? 'You' : firstName(m.sender_name)} · {fmtTime(m.created_at)}{mine && m.read_at ? ' · Seen' : ''}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {!staff && data.messages.length < 3 && !body && (
        <div className="suggests">{SUGGESTIONS.map((s) => <button key={s} type="button" onClick={() => { setBody(s); ta.current?.focus(); }}>{s}</button>)}</div>
      )}
      <form className="composer" onSubmit={send}>
        <textarea ref={ta} className="input" rows={1} placeholder={`Message ${other ? firstName(other) : 'your case team'}…`} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Message"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button className="btn primary icon-only" disabled={busy || !body.trim()} aria-label="Send"><Icon name="send" size={18} /></button>
      </form>
    </div>
  );
}

const EVENT_ICON = { status: 'activity', document: 'file', note: 'edit', message: 'message' };
export function Timeline({ events, limit }) {
  if (!events.length) return <Empty icon="activity" title="No activity yet" />;
  const list = limit ? events.slice(0, limit) : events;
  return (
    <ul className="timeline">
      {list.map((e) => (
        <li key={e.id} className={`${e.type} ${e.internal ? 'internal' : ''}`} title={EVENT_ICON[e.type]}>
          <div className="small">{e.internal ? <span className="badge amber" style={{ marginRight: 6 }}>Internal</span> : null}{e.message}</div>
          <div className="xs muted">{e.actor_name || 'System'} · {fmtDateTime(e.created_at)}</div>
        </li>
      ))}
    </ul>
  );
}

