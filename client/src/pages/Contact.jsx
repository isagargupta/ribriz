import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox, Field } from '../components/ui.jsx';
import { COMPANY, SERVICES, photo } from '../content.js';

const SERVICE = {
  relocation: 'Relocation',
  trc: 'TRC / PRC',
  vacancy: 'Vacancy or internship',
};

export default function Contact() {
  const [sp] = useSearchParams();
  const { user } = useAuth();
  const preset = SERVICE[sp.get('service')] || '';
  const [f, setF] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: '',
    nationality: user?.nationality === 'Nepal' ? 'Nepal' : user?.nationality === 'India' ? 'India' : '',
    interest: preset,
    message: '',
    website: '',
    source: 'contact',
  });
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  useEffect(() => { document.title = `Contact — ${COMPANY.name}`; }, []);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try { await api.post('/leads', f); setDone(true); } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  return (
    <div className="clean">
      <section className="clean-hero slim">
        <div className="container hero-grid">
          <div>
          <p className="eyebrow">Contact</p>
          <h1>Tell us which service you need.</h1>
          <p className="lede">Indian and Nepali clients only. We reply within one business day, in {COMPANY.languages}.</p>
          {done ? (
            <div className="card mt3"><div className="success">Thanks, {f.name.split(' ')[0]}. We have your note about {f.interest.toLowerCase()} and will write to <b>{f.email}</b>.</div></div>
          ) : (
            <form className="card form mt3" onSubmit={submit}>
              <div className="grid g2">
                <Field label="Full name"><input className="input" required value={f.name} onChange={set('name')} /></Field>
                <Field label="Email"><input className="input" type="email" required value={f.email} onChange={set('email')} /></Field>
                <Field label="Phone / WhatsApp" hint="optional"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
                <Field label="Nationality">
                  <select className="input" required value={f.nationality} onChange={set('nationality')}>
                    <option value="">Select</option>
                    <option>India</option>
                    <option>Nepal</option>
                  </select>
                </Field>
              </div>
              <Field label="Service">
                <select className="input" required value={f.interest} onChange={set('interest')}>
                  <option value="">Select</option>
                  {SERVICES.map((s) => <option key={s.id}>{s.id === 'vacancies' ? 'Vacancy or internship' : s.title}</option>)}
                </select>
              </Field>
              <Field label="Your situation">
                <textarea className="input" required minLength={10} rows={5} placeholder="Where you are now, and what you want to do." value={f.message} onChange={set('message')} />
              </Field>
              <input className="hp" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} aria-hidden />
              <ErrorBox error={err} />
              <button className="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
            </form>
          )}
          <p className="small muted mt3">{COMPANY.hours} · <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a></p>
          </div>
          <figure className="shot">
            <img src={photo('pt', 1400)} alt="Lisbon, a city clients relocate to" />
            <figcaption>Lisbon, Portugal</figcaption>
          </figure>
        </div>
      </section>
    </div>
  );
}
