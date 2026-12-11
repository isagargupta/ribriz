import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox, ROUTE_LABELS, eur, Icon, Flag } from '../components/ui.jsx';
import { COUNTRIES } from '../components/Flag.jsx';

const WORK = [
  ['remote_employee', 'laptop', 'Remote employee', 'Employed by a company outside the destination country'],
  ['freelancer', 'palette', 'Freelancer / contractor', 'Clients pay you for services'],
  ['business_owner', 'briefcase', 'Own an established business', 'You run a company that pays you'],
  ['founder', 'rocket', 'Startup founder', 'Building a scalable, innovative company'],
  ['investor', 'landmark', 'Investor', 'Capital to invest in funds, property or business'],
  ['passive', 'sun', 'Retired / passive income', 'Pension, rentals, dividends, royalties'],
  ['skilled_offer', 'graduation', 'Job offer in Europe', 'A skilled role with a European employer'],
];
const GOALS = [['pr', 'Path to permanent residence / citizenship'], ['low_presence', 'Keep residence with minimal time in-country'], ['low_tax', 'Favourable tax regime'], ['fast', 'Fastest possible processing']];

function Score({ value, ok }) {
  return <div className="score" style={{ '--p': value, '--c': ok ? 'var(--green)' : 'var(--gold)' }}><span>{value}</span></div>;
}

export default function Assessment() {
  const [sp] = useSearchParams();
  const { user } = useAuth();
  const [step, setStep] = useState(sp.get('work') ? 1 : 0);
  const [a, setA] = useState({ citizenship: 'non_eu', workType: sp.get('work') || '', monthlyIncome: '', savings: '', capital: '', hasDegree: false, yearsExperience: '', dependents: 0, countries: [], goals: [], email: '' });
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setA((s) => ({ ...s, [k]: v }));
  const toggle = (k, v) => setA((s) => ({ ...s, [k]: s[k].includes(v) ? s[k].filter((x) => x !== v) : [...s[k], v] }));
  const showIncome = !['investor'].includes(a.workType);
  const STEPS = 4;

  async function submit() {
    setErr(''); setBusy(true);
    try { setRes(await api.post('/assessment', { ...a, email: a.email || undefined })); window.scrollTo(0, 0); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  if (res) {
    return (
      <div className="narrow section tight">
        <div className="eyebrow">Your results</div>
        <h1>{res.eligible.length ? `You match ${res.eligible.length} route${res.eligible.length > 1 ? 's' : ''}` : 'No exact match — yet'}</h1>
        {res.euCitizen && <div className="notice mb3">As an EU/EEA/Swiss citizen you generally don’t need a visa to live in another EU country — just register your residence. The routes below matter if you’re applying for a non-EU family member, or want a specific tax regime.</div>}
        <p className="muted">Scored against current requirements for your profile{a.dependents ? ` and ${a.dependents} dependent${a.dependents > 1 ? 's' : ''}` : ''}. This is guidance, not legal advice — a specialist confirms everything at intake.</p>

        <div className="stack mt3">
          {res.eligible.map((r, i) => (
            <div key={r.program.slug} className="card" style={i === 0 ? { borderColor: 'var(--green)', borderWidth: 2 } : {}}>
              <div className="row top">
                <Score value={r.score} ok />
                <div className="grow">
                  <div className="row wrap" style={{ gap: 6 }}>{i === 0 && <span className="badge green">Best match</span>}<span className="badge">{ROUTE_LABELS[r.program.route_type]}</span></div>
                  <h3 className="mt1 row tight"><Flag code={r.program.country_code} size={22} />{r.program.name}</h3>
                  <ul className="ticks small">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
                  {!!r.gaps.length && <ul className="ticks warn small mt1">{r.gaps.map((x) => <li key={x}>{x}</li>)}</ul>}
                  <div className="row wrap mt2">
                    <Link to={user ? `/dashboard/new?program=${r.program.slug}` : `/register?next=${encodeURIComponent(`/dashboard/new?program=${r.program.slug}`)}`} className="btn accent sm">Start application</Link>
                    <Link to={`/programs/${r.program.slug}`} className="btn ghost sm">Program details</Link>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {!!res.nearMisses.length && (
          <>
            <h2 className="mt4">Close, but not quite</h2>
            <p className="muted">These routes could work if something changes — a raise, more savings, or a different work set-up.</p>
            <div className="stack">
              {res.nearMisses.map((r) => (
                <div key={r.program.slug} className="card flat">
                  <div className="row top">
                    <Score value={r.score} />
                    <div className="grow">
                      <Link to={`/programs/${r.program.slug}`}><h3 className="mb1 row tight"><Flag code={r.program.country_code} size={22} />{r.program.name}</h3></Link>
                      <ul className="ticks warn small">{r.gaps.map((x) => <li key={x}>{x}</li>)}</ul>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="cta-band mt4">
          <div style={{ position: 'relative', zIndex: 1 }}><h2>Want a second opinion?</h2><p>A specialist reviews your profile and compares up to 3 countries — {eur(149)}, credited if you go ahead.</p></div>
          <div className="row wrap" style={{ position: 'relative', zIndex: 1 }}>
            <Link to="/contact?source=consultation" className="btn accent">Book a review</Link>
            <button className="btn ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }} onClick={() => { setRes(null); setStep(0); }}>Retake</button>
          </div>
        </div>
      </div>
    );
  }

  const canNext = [!!a.workType, true, true, true][step];
  return (
    <div className="narrow section tight">
      <div className="eyebrow">Free eligibility check · about 3 minutes</div>
      <h1>Which European visa fits you?</h1>
      <div className="row mt2 mb3"><div className="progress grow"><div style={{ width: `${((step + 1) / STEPS) * 100}%` }} /></div><span className="small muted">Step {step + 1} of {STEPS}</span></div>

      <div className="card pad-lg">
        {step === 0 && (
          <>
            <h3>How do you (or will you) earn your income?</h3>
            <div className="options mt2">
              {WORK.map(([id, e, t, d]) => (
                <button key={id} className={`option ${a.workType === id ? 'on' : ''}`} onClick={() => { set('workType', id); }}>
                  <span className="opt-ico"><Icon name={e} /></span><span><b>{t}</b><span className="small muted">{d}</span></span>
                </button>
              ))}
            </div>
            <div className="mt3">
              <h4>Citizenship</h4>
              <div className="row wrap">
                <span className={`chip ${a.citizenship === 'non_eu' ? 'on' : ''}`} onClick={() => set('citizenship', 'non_eu')}>Non-EU passport</span>
                <span className={`chip ${a.citizenship === 'eu' ? 'on' : ''}`} onClick={() => set('citizenship', 'eu')}>EU / EEA / Swiss passport</span>
              </div>
            </div>
          </>
        )}

        {step === 1 && (
          <div className="form">
            <h3 className="mb0">Your finances</h3>
            <p className="small muted mb0">Approximate figures in euros are fine. We never share them.</p>
            {showIncome && <label className="field"><span>{a.workType === 'passive' ? 'Monthly passive income' : 'Monthly net income'} <span className="hint">— average of the last 6 months</span></span>
              <input className="input" type="number" min="0" inputMode="numeric" placeholder="e.g. 4000" value={a.monthlyIncome} onChange={(e) => set('monthlyIncome', e.target.value)} /></label>}
            <label className="field"><span>Savings you could show <span className="hint">— bank balance</span></span>
              <input className="input" type="number" min="0" inputMode="numeric" placeholder="e.g. 25000" value={a.savings} onChange={(e) => set('savings', e.target.value)} /></label>
            <label className="field"><span>Capital you could invest <span className="hint">— for investor routes (optional)</span></span>
              <input className="input" type="number" min="0" inputMode="numeric" placeholder="e.g. 0" value={a.capital} onChange={(e) => set('capital', e.target.value)} /></label>
          </div>
        )}

        {step === 2 && (
          <div className="form">
            <h3 className="mb0">You and your family</h3>
            <label className="check"><input type="checkbox" checked={a.hasDegree} onChange={(e) => set('hasDegree', e.target.checked)} /> I have a university degree (bachelor’s or higher)</label>
            <label className="field"><span>Years of professional experience</span>
              <input className="input" type="number" min="0" max="60" value={a.yearsExperience} onChange={(e) => set('yearsExperience', e.target.value)} placeholder="e.g. 5" /></label>
            <label className="field"><span>Family members moving with you <span className="hint">— spouse/partner, children</span></span>
              <select className="input" value={a.dependents} onChange={(e) => set('dependents', Number(e.target.value))}>
                {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 0 ? 'Just me' : `${n} dependent${n > 1 ? 's' : ''}`}</option>)}
              </select></label>
          </div>
        )}

        {step === 3 && (
          <>
            <h3>Preferences</h3>
            <h4 className="mt2">Countries you’re considering <span className="muted small">(leave empty for any)</span></h4>
            <div className="row wrap">{COUNTRIES.map(([c, n]) => <span key={c} className={`chip ${a.countries.includes(c) ? 'on' : ''}`} onClick={() => toggle('countries', c)}><Flag code={c} size={16} />{n}</span>)}</div>
            <h4 className="mt3">What matters most?</h4>
            <div className="stack">{GOALS.map(([g, l]) => <label key={g} className="check"><input type="checkbox" checked={a.goals.includes(g)} onChange={() => toggle('goals', g)} /> {l}</label>)}</div>
            {!user && <label className="field mt3"><span>Email <span className="hint">— optional, to save your results</span></span><input className="input" type="email" value={a.email} onChange={(e) => set('email', e.target.value)} placeholder="you@example.com" /></label>}
          </>
        )}

        <ErrorBox error={err} />
        <div className="row between mt3">
          <button className="btn ghost" disabled={step === 0} onClick={() => setStep(step - 1)}><Icon name="arrowLeft" size={16} />Back</button>
          {step < STEPS - 1
            ? <button className="btn" disabled={!canNext} onClick={() => setStep(step + 1)}>Continue <Icon name="arrowRight" size={16} /></button>
            : <button className="btn accent" disabled={busy} onClick={submit}>{busy ? 'Scoring…' : 'See my matches'}</button>}
        </div>
      </div>
    </div>
  );
}
