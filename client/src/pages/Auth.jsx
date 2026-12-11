import { useState } from 'react';
import { Link, useNavigate, useSearchParams, Navigate } from 'react-router-dom';
import { useAuth, homeFor } from '../auth.jsx';
import { ErrorBox, Field, Icon } from '../components/ui.jsx';
import { Logo } from '../components/Layout.jsx';
import { COMPANY } from '../content.js';
import { api } from '../api.js';

function AuthShell({ children, aside = 'portal' }) {
  return (
    <div className="auth">
      <div className="auth-form">
        <div className="row between"><Logo /><Link to="/" className="small muted row tight"><Icon name="arrowLeft" size={15} />Back to site</Link></div>
        <div className="inner">{children}</div>
        <p className="xs muted mb0">© {new Date().getFullYear()} {COMPANY.name} · <a href={`mailto:${COMPANY.email}`} className="muted">{COMPANY.email}</a></p>
      </div>
      <aside className="auth-aside" aria-hidden>
        <div>
          <div className="eyebrow" style={{ color: 'var(--accent)' }}>Client portal</div>
          <h2>{aside === 'register' ? 'Your visa application, in one place.' : 'Everything about your move, one sign-in away.'}</h2>
          <ul className="ticks mt3">
            <li>See exactly where your application stands</li>
            <li>Upload documents and get each one reviewed</li>
            <li>Message your case manager directly</li>
            <li>Follow every stage, from checklist to residence card</li>
          </ul>
        </div>
        <div className="auth-preview">
          <div className="row between"><b style={{ color: '#fff' }}>Portugal D8 Digital Nomad</b><span className="badge amber">Documents</span></div>
          <div className="tracker mt2" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>{[1, 1, 0, 0, 0, 0].map((d, i) => <div key={i} className={d ? 'done' : i === 2 ? 'cur' : ''}><div className="bar" /></div>)}</div>
          <div className="row mt2 small" style={{ color: '#c9d3e6' }}><Icon name="checkCircle" size={16} />Passport approved · 2 documents left</div>
        </div>
      </aside>
    </div>
  );
}

const safeNext = (n, fallback) => (n && n.startsWith('/') && !n.startsWith('//') ? n : fallback);

export function Login() {
  const { login, user } = useAuth();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={safeNext(sp.get('next'), homeFor(user))} replace />;

  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const u = await login(f.email, f.password);
      nav(safeNext(sp.get('next'), homeFor(u)), { replace: true });
    } catch (e2) { setErr(e2.message); setBusy(false); }
  }
  return (
    <AuthShell>
        <h1>Welcome back</h1>
        <p className="muted">Sign in to track your application.</p>
        <form className="form mt3" onSubmit={submit}>
          <Field label="Email"><input className="input" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Password"><input className="input" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          <div className="row end" style={{ marginTop: -8 }}><Link to="/forgot-password" className="small">Forgot password?</Link></div>
          <ErrorBox error={err} />
          <button className="btn primary lg block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="center small mb0">New here? <Link to={`/register${sp.get('next') ? `?next=${encodeURIComponent(sp.get('next'))}` : ''}`}>Create an account</Link></p>
        </form>
        {import.meta.env.DEV && <div className="demo-box mt2">Dev mode: demo client, employee and admin accounts are listed in <code>server/seed.js</code> and the README.</div>}
    </AuthShell>
  );
}

export function Register() {
  const { register, user } = useAuth();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', email: '', password: '', nationality: '', phone: '', agree: false });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={safeNext(sp.get('next'), '/dashboard')} replace />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function submit(e) {
    e.preventDefault(); setErr('');
    if (!f.agree) return setErr('Please accept the terms to continue.');
    setBusy(true);
    try { await register(f); nav(safeNext(sp.get('next'), '/dashboard'), { replace: true }); }
    catch (e2) { setErr(e2.message); setBusy(false); }
  }
  return (
    <AuthShell aside="register">
        <h1>Create your account</h1>
        <p className="muted">Start an application and track it end to end.</p>
        <form className="form mt3" onSubmit={submit}>
          <Field label="Full name" hint="as on your passport"><input className="input" required autoComplete="name" value={f.name} onChange={set('name')} /></Field>
          <Field label="Email"><input className="input" type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Password" hint="min. 8 characters"><input className="input" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
          <div className="grid g2">
            <Field label="Nationality" hint="We work with Indian and Nepali clients"><input className="input" value={f.nationality} onChange={set('nationality')} placeholder="India or Nepal" /></Field>
            <Field label="Phone" hint="optional"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
          </div>
          <label className="check small"><input type="checkbox" checked={f.agree} onChange={set('agree')} /> I understand {COMPANY.name} is an immigration support service, not a law firm, and that visa decisions are made by the authorities.</label>
          <ErrorBox error={err} />
          <button className="btn primary lg block" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
          <p className="center small mb0">Already have an account? <Link to={`/login${sp.get('next') ? `?next=${encodeURIComponent(sp.get('next'))}` : ''}`}>Sign in</Link></p>
        </form>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await api.post('/auth/forgot', { email }); setSent(true); } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }
  return (
    <AuthShell>
        <h1>Forgot your password?</h1>
        <p className="muted">We’ll email you a link to choose a new one.</p>
        {sent ? (
          <div className="mt3"><div className="success">If an account exists for <b>{email}</b>, a reset link is on its way. It expires in 1 hour.</div>
            <p className="center small mt2 mb0"><Link to="/login">Back to sign in</Link></p></div>
        ) : (
          <form className="form mt3" onSubmit={submit}>
            <Field label="Email"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <ErrorBox error={err} />
            <button className="btn primary lg block" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
            <p className="center small mb0"><Link to="/login">Back to sign in</Link></p>
          </form>
        )}
    </AuthShell>
  );
}

export function ResetPassword() {
  const [sp] = useSearchParams();
  const { setUser } = useAuth();
  const nav = useNavigate();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const token = sp.get('token') || '';
  const invite = sp.get('invite') === '1';
  async function submit(e) {
    e.preventDefault(); setErr('');
    if (pw !== pw2) return setErr('Passwords don’t match.');
    setBusy(true);
    try { const d = await api.post('/auth/reset', { token, password: pw }); setUser(d.user); nav(homeFor(d.user), { replace: true }); }
    catch (e2) { setErr(e2.message); setBusy(false); }
  }
  return (
    <AuthShell>
        <h1>{invite ? 'Set up your workspace account' : 'Choose a new password'}</h1>
        <p className="muted">{invite ? 'Choose the password you’ll use to sign in to the team workspace.' : 'This signs you out on every other device.'}</p>
        {!token ? <div className="mt3"><div className="error">This link is missing its token. <Link to="/forgot-password">Request a new link</Link>.</div></div> : (
          <form className="form mt3" onSubmit={submit}>
            <Field label="New password" hint="min. 8 characters"><input className="input" type="password" minLength={8} required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
            <Field label="Confirm password"><input className="input" type="password" minLength={8} required autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
            <ErrorBox error={err} />
            <button className="btn primary lg block" disabled={busy}>{busy ? 'Saving…' : invite ? 'Set password and sign in' : 'Set new password'}</button>
            <p className="center small mb0"><Link to="/forgot-password">Request a new link</Link></p>
          </form>
        )}
    </AuthShell>
  );
}
