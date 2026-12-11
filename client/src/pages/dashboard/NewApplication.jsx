import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useFetch, Spinner, ErrorBox, Field, ROUTE_LABELS, Icon, Flag } from '../../components/ui.jsx';

export default function NewApplication() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { data } = useFetch('/programs');
  const [f, setF] = useState({ program: sp.get('program') || '', dependents: 0, monthlyIncome: '', employmentType: '', targetDate: '', notes: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (!data) return <Spinner />;
  const programs = data.programs.filter((p) => p.status !== 'closed');
  const prog = programs.find((p) => p.slug === f.program);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const grouped = Object.keys(ROUTE_LABELS).map((t) => [t, programs.filter((p) => p.route_type === t)]).filter(([, l]) => l.length);

  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const { id } = await api.post('/applications', f); nav(`/dashboard/applications/${id}`); }
    catch (e2) { setErr(e2.message); setBusy(false); }
  }

  return (
    <>
      <div className="page-head"><div><h1>Start a new application</h1><p>You’ll get a personalised document checklist and a case manager straight away.</p></div></div>
      <div className="layout-side">
        <form className="form" onSubmit={submit}>
          <div className="card form">
            <h3 className="mb0">1. Program</h3>
            <Field label="Which visa are you applying for?">
              <select className="input" required value={f.program} onChange={(e) => setF({ ...f, program: e.target.value, dependents: 0 })}>
                <option value="">Choose a program…</option>
                {grouped.map(([t, list]) => <optgroup key={t} label={ROUTE_LABELS[t]}>{list.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}</optgroup>)}
              </select>
            </Field>
            {prog && <div className="small muted">{prog.income_requirement} <Link to={`/programs/${prog.slug}`} target="_blank">Details</Link></div>}
            <p className="small mb0">Not sure? <Link to="/assessment">Take the eligibility check</Link>.</p>
          </div>


          <div className="card form">
            <h3 className="mb0">2. Your situation</h3>
            <div className="grid g2">
              <Field label="Family members included">
                <select className="input" value={f.dependents} disabled={prog && !prog.family_allowed} onChange={(e) => setF({ ...f, dependents: Number(e.target.value) })}>
                  {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 0 ? 'Just me' : `${n} dependent${n > 1 ? 's' : ''}`}</option>)}
                </select>
              </Field>
              <Field label="Monthly net income (EUR)"><input className="input" type="number" min="0" value={f.monthlyIncome} onChange={set('monthlyIncome')} /></Field>
              <Field label="Employment type">
                <select className="input" value={f.employmentType} onChange={set('employmentType')}>
                  <option value="">Select…</option>
                  <option value="remote_employee">Remote employee</option><option value="freelancer">Freelancer / contractor</option>
                  <option value="business_owner">Business owner</option><option value="founder">Startup founder</option>
                  <option value="investor">Investor</option><option value="passive">Retired / passive income</option><option value="skilled_offer">Job offer in Europe</option>
                </select>
              </Field>
              <Field label="Target move date"><input className="input" type="date" min={new Date().toISOString().slice(0, 10)} value={f.targetDate} onChange={set('targetDate')} /></Field>
            </div>
            {prog && !prog.family_allowed && <div className="notice">This program does not allow dependents.</div>}
            <Field label="Anything we should know?" hint="optional"><textarea className="input" value={f.notes} onChange={set('notes')} placeholder="Previous visa refusals, where you’ll apply from, timing constraints…" /></Field>
          </div>
          <ErrorBox error={err} />
        </form>

        <aside className="sticky">
          <div className="card">
            <h3>Summary</h3>
            <div className="stack small">
              <div className="row between"><span className="muted">Program</span><b className="row tight" style={{ textAlign: 'right' }}>{prog ? <><Flag code={prog.country_code} size={18} />{prog.country}</> : '—'}</b></div>
              <div className="row between"><span className="muted">Visa</span><b style={{ textAlign: 'right' }}>{prog ? prog.name : '—'}</b></div>
              <div className="row between"><span className="muted">Family members</span><b>{f.dependents ? f.dependents : 'Just you'}</b></div>
              <div className="divider" style={{ margin: '6px 0' }} />
              <ul className="ticks small"><li>Personal document checklist</li><li>A case manager assigned straight away</li><li>Every file reviewed before filing</li></ul>
            </div>
            {prog?.gov_fee && <p className="xs muted mt2">Government fees for this visa: {prog.gov_fee}, paid directly to the authorities.</p>}
            <button className="btn primary lg block" disabled={busy || !f.program} onClick={submit}>{busy ? 'Creating…' : <>Open application <Icon name="arrowRight" size={16} /></>}</button>
          </div>
        </aside>
      </div>
    </>
  );
}
