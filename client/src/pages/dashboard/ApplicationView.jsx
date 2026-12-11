import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useFetch, Spinner, ErrorBox, StatusBadge, Field, Icon, Flag, fmtDate, initials, ago, useToast } from '../../components/ui.jsx';
import { Tracker, StageList, DocumentsPanel, MessagesPanel, Timeline, FLOW_LABELS } from '../../components/CasePanels.jsx';
import { usePortal } from './Dashboard.jsx';

const WAITING = {
  intake: ['Your case manager is checking your eligibility', 'We confirm you qualify and finalise your checklist — usually within 2 business days.'],
  documents: ['We’re reviewing your documents', 'Everything you need to upload is in. We’ll message you if anything needs changing.'],
  review: ['We’re preparing your application', 'Forms, cover letter and a final consistency check. Nothing needed from you right now.'],
  filed: ['Your application has been filed', 'We’ll share appointment details and any requests from the authorities here.'],
  decision: ['The authorities are assessing your file', 'Typical waiting times are on your program page. We’ll tell you the moment we hear.'],
  approved: ['Congratulations — your visa is approved', 'Check your messages for how to collect your visa or residence card.'],
  rejected: ['Your application was not approved', 'Your case manager will contact you about appeal or reapplication options.'],
  withdrawn: ['This application was withdrawn', 'Start a new application any time from your portal.'],
};

function nextAction(data, base) {
  const a = data.application;
  if (['approved', 'rejected', 'withdrawn'].includes(a.status)) return { eyebrow: 'Status', title: WAITING[a.status][0], text: WAITING[a.status][1], cta: a.status === 'approved' ? ['Open messages', `${base}/messages`] : null };
  const rejected = data.documents.filter((d) => d.status === 'rejected');
  const missing = data.documents.filter((d) => d.required && d.status === 'missing');
  const unread = data.messages.filter((m) => m.sender_id !== a.user_id && !m.read_at).length;
  if (rejected.length) return { eyebrow: 'Action needed', title: `Fix ${rejected.length === 1 ? `your ${rejected[0].label.toLowerCase()}` : `${rejected.length} documents`}`, text: rejected[0].reviewer_note || 'Your advisor asked for a change.', cta: ['Review and re-upload', `${base}/documents`] };
  if (missing.length) return { eyebrow: 'Your next step', title: `Upload ${missing.length} document${missing.length > 1 ? 's' : ''}`, text: `Start with your ${missing[0].label.toLowerCase()}. ${missing.length > 1 ? `Then ${missing.length - 1} more on your checklist.` : 'That’s the last one!'}`, cta: ['Upload documents', `${base}/documents`] };
  if (unread) return { eyebrow: 'New message', title: 'Your advisor sent you a message', text: 'Read and reply in your conversation.', cta: ['Open messages', `${base}/messages`] };
  return { eyebrow: 'Nothing to do right now', title: WAITING[a.status][0], text: WAITING[a.status][1], cta: null, waiting: true };
}

export default function ApplicationView() {
  const { id, section = 'overview' } = useParams();
  const { reload: reloadList } = usePortal();
  const { data, error, setData: set } = useFetch(`/applications/${id}`);
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const base = `/dashboard/applications/${id}`;
  const setData = useCallback((d) => { set(d); reloadList(); }, [set, reloadList]);
  useEffect(() => { if (data) reloadList(); }, [!!data]); // eslint-disable-line react-hooks/exhaustive-deps -- opening a case marks messages read


  const legacyTab = sp.get('tab');
  if (legacyTab) return <Navigate to={`${base}/${legacyTab === 'billing' ? 'overview' : legacyTab === 'activity' ? 'timeline' : legacyTab}?${new URLSearchParams([...sp].filter(([k]) => k !== 'tab'))}`} replace />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Spinner />;
  const a = data.application;
  const closed = ['approved', 'rejected', 'withdrawn'].includes(a.status);

  async function withdraw() {
    if (!confirm('Withdraw this application? Your case manager will be notified. This cannot be undone from the portal.')) return;
    try { setData(await api.patch(`/applications/${a.id}`, { withdraw: true })); toast('Application withdrawn'); nav(base); } catch (e) { toast(e.message, true); }
  }

  const head = (title, sub, action) => (
    <div className="page-head">
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{action}
    </div>
  );

  if (section === 'documents') return <>{head('Documents', `Your checklist for ${a.program_name}. Each file is reviewed by your case manager before filing.`)}<DocumentsPanel data={data} onChange={setData} /></>;
  if (section === 'messages') return <>{head('Messages', null)}<div style={{ marginTop: -8 }}><MessagesPanel data={data} onChange={setData} /></div></>;
  if (section === 'timeline') return <>{head('Timeline', 'Everything that has happened on your application.')}<div className="card"><Timeline events={data.events} /></div></>;
  if (section === 'details') return <>{head('Application details', `${a.ref} · ${a.program_name}`)}<Details data={data} onChange={setData} closed={closed} onWithdraw={withdraw} /></>;
  if (section !== 'overview') return <Navigate to={base} replace />;

  const next = nextAction(data, base);
  const req = data.documents.filter((d) => d.required);
  const lastMsg = data.messages[data.messages.length - 1];

  return (
    <>
      <div className="page-head">
        <div>
          <div className="row wrap tight mb1"><Flag code={a.country_code} size={22} /><span className="small muted">{a.country}</span><span className="faint">·</span><span className="small muted mono">{a.ref}</span></div>
          <h1>{a.program_name}</h1>
        </div>
        <div className="row tight"><StatusBadge status={a.status} label={a.status_label} /><Link to={`${base}/details`} className="btn ghost sm"><Icon name="settings" size={15} />Details</Link></div>
      </div>

      <div className={`next-card mb3 ${next.waiting ? 'calm' : ''}`}>
        <div>
          <div className="eyebrow row tight">{next.waiting ? <Icon name="checkCircle" size={15} /> : <Icon name="arrowRight" size={15} />}{next.eyebrow}</div>
          <h2>{next.title}</h2>
          <p>{next.text}</p>
        </div>
        {next.cta && <Link to={next.cta[1]} className="btn gold lg">{next.cta[0]} <Icon name="arrowRight" className="icon-move" /></Link>}
      </div>

      <div className="card mb3">
        <div className="card-title"><h3>Progress</h3><span className="small muted">{FLOW_LABELS[a.status] ? `Stage: ${FLOW_LABELS[a.status]}` : a.status_label}</span></div>
        <Tracker status={a.status} />
      </div>

      <div className="overview-grid">
        <div className="stack" style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
          <div className="card">
            <div className="card-title"><h3>Documents</h3><Link to={`${base}/documents`} className="small">Open checklist <Icon name="arrowRight" size={14} /></Link></div>
            <div className="row" style={{ gap: 18 }}>
              <div className="ring" style={{ '--p': data.progress }}><span>{data.progress}%</span></div>
              <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, flex: 1 }}>
                <MiniStat n={req.filter((d) => ['missing', 'rejected'].includes(d.status)).length} l="To upload" tone="amber" />
                <MiniStat n={data.documents.filter((d) => d.status === 'uploaded').length} l="In review" tone="blue" />
                <MiniStat n={req.filter((d) => d.status === 'approved').length} l="Approved" tone="green" />
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-title"><h3>Recent activity</h3><Link to={`${base}/timeline`} className="small">See all <Icon name="arrowRight" size={14} /></Link></div>
            <Timeline events={data.events} limit={5} />
          </div>
          <div className="card">
            <h3 className="mb2">Your journey</h3>
            <StageList status={a.status} events={data.events} />
          </div>
        </div>

        <div className="stack" style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
          <div className="card">
            <div className="small muted mb2">Your case manager</div>
            <div className="row">
              <div className="avatar lg">{a.manager_name ? initials(a.manager_name) : <Icon name="user" />}</div>
              <div><b>{a.manager_name || 'Being assigned'}</b><div className="xs muted">{a.manager_name ? 'Replies within 1 business day' : 'You’ll be introduced shortly'}</div></div>
            </div>
            {lastMsg && <div className="last-msg mt2"><span className="xs muted">{lastMsg.sender_id === a.user_id ? 'You' : lastMsg.sender_name} · {ago(lastMsg.created_at)}</span><p className="small mb0">{lastMsg.body.length > 120 ? lastMsg.body.slice(0, 120) + '…' : lastMsg.body}</p></div>}
            <Link to={`${base}/messages`} className="btn primary block mt2"><Icon name="message" size={16} />Send a message</Link>
          </div>
          <div className="card">
            <h3 className="mb1">Key dates</h3>
            <dl className="kv small" style={{ gridTemplateColumns: '1fr auto' }}>
              <dt>Opened</dt><dd>{fmtDate(a.created_at)}</dd>
              <dt>Last update</dt><dd>{ago(a.updated_at)}</dd>
              <dt>Target move</dt><dd>{a.target_date ? fmtDate(a.target_date) : <Link to={`${base}/details`}>Add date</Link>}</dd>
            </dl>
            <Link to={`/programs/${a.program_slug}`} className="small row tight mt1"><Icon name="info" size={15} />Program requirements</Link>
          </div>
        </div>
      </div>
    </>
  );
}

function MiniStat({ n, l, tone }) {
  return <div className={`mini-stat ${tone}`}><b>{n}</b><span>{l}</span></div>;
}

function Details({ data, onChange, closed, onWithdraw }) {
  const a = data.application;
  const toast = useToast();
  const [f, setF] = useState({ target_date: a.target_date || '', client_notes: a.client_notes || '', monthly_income_eur: a.monthly_income_eur ?? '' });
  async function save(e) {
    e.preventDefault();
    try { onChange(await api.patch(`/applications/${a.id}`, f)); toast('Saved'); } catch (e2) { toast(e2.message, true); }
  }
  return (
    <div className="overview-grid">
      <form className="card form" onSubmit={save}>
        <dl className="kv small">
          <dt>Reference</dt><dd className="mono">{a.ref}</dd>
          <dt>Program</dt><dd>{a.program_name}</dd>
          <dt>Dependents</dt><dd>{a.dependents || 'None'}</dd>
          <dt>Opened</dt><dd>{fmtDate(a.created_at)}</dd>
        </dl>
        <div className="grid g2">
          <Field label="Target move date"><input className="input" type="date" disabled={closed} value={f.target_date} onChange={(e) => setF({ ...f, target_date: e.target.value })} /></Field>
          <Field label="Monthly income (EUR)"><input className="input" type="number" disabled={closed} value={f.monthly_income_eur} onChange={(e) => setF({ ...f, monthly_income_eur: e.target.value })} /></Field>
        </div>
        <Field label="Notes for your case manager"><textarea className="input" disabled={closed} value={f.client_notes} onChange={(e) => setF({ ...f, client_notes: e.target.value })} /></Field>
        {!closed && <div><button className="btn primary">Save changes</button></div>}
      </form>
      <div className="stack" style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
        {a.official_url && <div className="card"><h3>Official source</h3><p className="small muted">We check requirements against the official source before filing.</p><a href={a.official_url} target="_blank" rel="noreferrer noopener" className="small row tight">{new URL(a.official_url).host}<Icon name="external" size={14} /></a></div>}
        <div className="card">
          <h3>Withdraw application</h3>
          <p className="small muted">If your plans change you can withdraw. Message your case manager first if you’re unsure.</p>
          <button className="btn danger sm" disabled={closed} onClick={onWithdraw}>Withdraw application</button>
        </div>
      </div>
    </div>
  );
}
