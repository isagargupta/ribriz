import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useMatch, useNavigate, useOutletContext } from 'react-router-dom';
import { useAuth } from '../../auth.jsx';
import { api } from '../../api.js';
import { Logo } from '../../components/Layout.jsx';
import { useFetch, Spinner, Empty, StatusBadge, ErrorBox, Field, Icon, Flag, fmtDate, ago, initials, firstName, useToast } from '../../components/ui.jsx';
import { COMPANY } from '../../content.js';

const CLOSED = ['approved', 'rejected', 'withdrawn'];
export const usePortal = () => useOutletContext();

function UserMenu({ user, admin, workspace }) {
  const { logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef();
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const off = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, [open]);
  return (
    <div className="user-menu" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        <span className="avatar sm">{initials(user.name)}</span><span className="hide-sm">{firstName(user.name)}</span><Icon name="chevronDown" size={14} />
      </button>
      {open && (
        <div className="dropdown" role="menu">
          <div className="head"><b style={{ display: 'block' }}>{user.name}</b><span className="xs muted">{user.email}</span></div>
          {admin ? <Link to="/admin/emails"><Icon name="mail" size={16} />Email outbox</Link> : workspace ? <Link to="/workspace/profile"><Icon name="settings" size={16} />Account settings</Link> : <Link to="/dashboard/profile"><Icon name="settings" size={16} />Profile & settings</Link>}
          {(user.role === 'admin' || user.role === 'staff') && !workspace && <Link to="/workspace"><Icon name="briefcase" size={16} />My workspace</Link>}
          {user.role === 'admin' && !admin && <Link to="/admin"><Icon name="layers" size={16} />Admin console</Link>}
          {admin && <Link to="/dashboard"><Icon name="user" size={16} />Client view</Link>}
          <Link to="/"><Icon name="globe" size={16} />Website</Link>
          <button onClick={async () => { await logout(); nav('/'); }}><Icon name="logout" size={16} />Sign out</button>
        </div>
      )}
    </div>
  );
}
export { UserMenu };

export function DashboardLayout() {
  const { user } = useAuth();
  const { data, reload, error } = useFetch('/applications');
  const m = useMatch('/dashboard/applications/:id/*');
  const loc = useLocation();
  const apps = data?.applications || [];
  const routeId = m ? Number(m.params.id) : null;
  const [lastId, setLastId] = useState(() => Number(localStorage.getItem('rm_case')) || null);
  useEffect(() => { if (routeId) { setLastId(routeId); localStorage.setItem('rm_case', routeId); } }, [routeId]);
  const current = apps.find((a) => a.id === routeId) || apps.find((a) => a.id === lastId) || apps.find((a) => !CLOSED.includes(a.status)) || apps[0];
  const base = current ? `/dashboard/applications/${current.id}` : null;
  const unread = apps.reduce((s, a) => s + a.unread, 0);
  const todo = apps.filter((a) => !CLOSED.includes(a.status)).reduce((s, a) => s + a.docs_todo, 0);
  const section = m?.params['*'] || (m ? 'overview' : null);
  const crumb = loc.pathname === '/dashboard' ? 'Home' : loc.pathname.startsWith('/dashboard/new') ? 'New application' : loc.pathname.startsWith('/dashboard/profile') ? 'Profile & settings' : loc.pathname.startsWith('/dashboard/applications') ? (current?.program_name || 'Application') : '';
  const SECTION = { overview: 'Overview', documents: 'Documents', messages: 'Messages', timeline: 'Timeline', details: 'Details' };
  useEffect(() => { document.title = `${crumb || 'Portal'} · ${COMPANY.name}`; }, [crumb]);

  const caseLinks = current ? [
    ['overview', 'home', 'Overview', 0],
    ['documents', 'files', 'Documents', current.docs_todo],
    ['messages', 'message', 'Messages', current.unread],
    ['timeline', 'activity', 'Timeline', 0],
  ] : [];

  return (
    <div className="app">
      <aside className="app-side" aria-label="Portal navigation">
        <Logo to="/dashboard" />
        {current ? (
          <Link to={base} className="case-switch" title="Current application">
            <Flag code={current.country_code} size={26} />
            <span style={{ minWidth: 0 }}><b>{current.program_name}</b><small>{current.ref} · {current.status_label}</small></span>
          </Link>
        ) : null}
        {current && caseLinks.map(([k, ic, l, c]) => (
          <NavLink key={k} to={k === 'overview' ? base : `${base}/${k}`} end={k === 'overview'} className={() => (routeId === current.id && section === k ? 'active' : '')}>
            <Icon name={ic} size={18} />{l}{c > 0 && <span className="count">{c}</span>}
          </NavLink>
        ))}
        <div className="label">Account</div>
        <NavLink end to="/dashboard"><Icon name="grid" size={18} />All applications{apps.length > 1 && <span className="badge" style={{ marginLeft: 'auto' }}>{apps.length}</span>}</NavLink>
        <NavLink to="/dashboard/new"><Icon name="plus" size={18} />New application</NavLink>
        <NavLink to="/dashboard/profile"><Icon name="settings" size={18} />Profile & settings</NavLink>
        <div className="label">Resources</div>
        <Link to="/programs"><Icon name="map" size={18} />Visa programs</Link>
        <Link to="/assessment"><Icon name="compass" size={18} />Eligibility check</Link>
        <div className="side-foot">
          <div className="help-card">
            <b>Questions?</b>
            Your case manager replies within one business day.
            {current && <Link to={`${base}/messages`} className="btn sm block mt2" style={{ background: '#fff', color: 'var(--brand-700)' }}><Icon name="message" size={15} />Message advisor</Link>}
          </div>
          {user.role === 'admin' && <Link to="/admin"><Icon name="layers" size={18} />Admin console</Link>}
        </div>
      </aside>

      <div className="app-main">
        <header className="app-top">
          <div className="mobile-only"><Logo to="/dashboard" /></div>
          <div className="crumb hide-sm">
            <Link to="/dashboard" style={{ color: 'inherit', textDecoration: 'none' }}>Portal</Link>
            {crumb && crumb !== 'Home' && <><Icon name="chevronRight" size={14} /><b>{crumb}</b></>}
            {m && section !== 'overview' && SECTION[section] && <><Icon name="chevronRight" size={14} /><b>{SECTION[section]}</b></>}
          </div>
          <div className="grow" />
          <Link to={current && unread ? `${base}/messages` : current && todo ? `${base}/documents` : '/dashboard'} className="btn subtle icon-only bell" aria-label={`${unread} unread messages, ${todo} documents to upload`}>
            <Icon name="bell" size={19} />{unread + todo > 0 && <span className="count">{unread + todo}</span>}
          </Link>
          <UserMenu user={user} />
        </header>
        <main className="app-content">
          {error ? <ErrorBox error={error} /> : !data ? <Spinner /> : <Outlet context={{ apps, reload, current }} />}
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Portal">
        <NavLink end to={base || '/dashboard'}><Icon name="home" size={20} />Home</NavLink>
        <NavLink to={base ? `${base}/documents` : '/dashboard/new'}><Icon name="files" size={20} />Docs{current?.docs_todo > 0 && <span className="count">{current.docs_todo}</span>}</NavLink>
        <NavLink to={base ? `${base}/messages` : '/contact'}><Icon name="message" size={20} />Chat{current?.unread > 0 && <span className="count">{current.unread}</span>}</NavLink>
        <NavLink to={base ? `${base}/timeline` : '/programs'}><Icon name="activity" size={20} />{base ? 'Timeline' : 'Visas'}</NavLink>
        <NavLink to="/dashboard/profile"><Icon name="user" size={20} />Me</NavLink>
      </nav>
    </div>
  );
}

export function DashboardHome() {
  const { user } = useAuth();
  const { apps } = usePortal();
  const open = apps.filter((a) => !CLOSED.includes(a.status));
  const loc = useLocation();
  // One active case: go straight into it — that's what clients come here for.
  if (open.length === 1 && apps.length === 1 && !loc.state?.stay) return <Navigate to={`/dashboard/applications/${open[0].id}`} replace />;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  if (!apps.length) {
    return (
      <div className="narrow" style={{ width: '100%', maxWidth: 760 }}>
        <div className="page-head"><div><h1>{greet}, {firstName(user.name)}</h1><p>Welcome to your client portal. Let’s get your move started.</p></div></div>
        <div className="next-card mb3">
          <div>
            <div className="eyebrow">Step 1</div>
            <h2>Choose your visa and open an application</h2>
            <p>You’ll get a personal document checklist and a named case manager straight away.</p>
          </div>
          <Link to="/dashboard/new" className="btn gold lg">Start application <Icon name="arrowRight" /></Link>
        </div>
        <div className="grid g2">
          <Link to="/assessment" className="card hover"><div className="feat-ico mb2"><Icon name="compass" /></div><h3>Not sure which visa?</h3><p className="small muted mb0">Answer a few questions and we’ll rank every program for your situation.</p></Link>
          <Link to="/contact?source=consultation" className="card hover"><div className="feat-ico mb2"><Icon name="calendar" /></div><h3>Talk to a specialist</h3><p className="small muted mb0">Book a 45-minute review call — credited if you go ahead.</p></Link>
        </div>
        <h3 className="mt4">How the portal works</h3>
        <ol className="stage-list mt2">
          {[['Open an application', 'Pick the visa you’re applying for.'], ['Upload your documents', 'Follow your checklist — we review every file.'], ['Talk to your advisor', 'Message your case manager any time.'], ['Track to approval', 'See every stage until your visa is granted.']].map(([t, d], i) => (
            <li key={t}><span className="dot">{i + 1}</span><div><b>{t}</b><small>{d}</small></div></li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <>
      <div className="page-head">
        <div><h1>{greet}, {firstName(user.name)}</h1><p>{open.length ? `You have ${open.length} active application${open.length > 1 ? 's' : ''}.` : 'All your applications are closed.'}</p></div>
        <Link to="/dashboard/new" className="btn primary"><Icon name="plus" size={16} />New application</Link>
      </div>
      <div className="stack">
        {apps.map((a) => {
          const pct = a.docs_total ? Math.round((a.docs_approved / a.docs_total) * 100) : 0;
          return (
            <Link key={a.id} to={`/dashboard/applications/${a.id}`} className="card hover app-row">
              <Flag code={a.country_code} size={36} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="row wrap tight"><h3 className="mb0">{a.program_name}</h3><StatusBadge status={a.status} label={a.status_label} /></div>
                <div className="small muted mt1">{a.ref} · opened {fmtDate(a.created_at)} · updated {ago(a.updated_at)}</div>
                <div className="row mt2" style={{ maxWidth: 380 }}><div className="progress grow"><div style={{ width: `${pct}%` }} /></div><span className="xs muted nowrap">{a.docs_approved}/{a.docs_total} documents</span></div>
              </div>
              <div className="row wrap tight" style={{ justifyContent: 'flex-end' }}>
                {a.docs_todo > 0 && <span className="badge amber">{a.docs_todo} to upload</span>}
                {a.unread > 0 && <span className="badge brand">{a.unread} new message{a.unread > 1 ? 's' : ''}</span>}
                <Icon name="chevronRight" className="faint" />
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}

export function Profile({ staff = false }) {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ name: user.name, phone: user.phone || '', nationality: user.nationality || '', country_of_residence: user.country_of_residence || '', email_notifications: user.email_notifications !== false, currentPassword: '', newPassword: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const d = await api.patch('/auth/me', f); setUser(d.user); setF({ ...f, currentPassword: '', newPassword: '' }); toast('Changes saved'); } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }
  return (
    <div style={{ maxWidth: 760 }}>
      <div className="page-head"><div><h1>{staff ? 'Account settings' : 'Profile & settings'}</h1><p>{staff ? 'Your name and phone are shown to colleagues in the team directory.' : 'Keep your details current — we use them on your application forms.'}</p></div></div>
      <form onSubmit={save} className="stack" style={{ display: 'grid', gap: 20 }}>
        <section className="card form">
          <div className="row"><span className="avatar lg">{initials(user.name)}</span><div><b>{user.name}</b><div className="small muted">{user.email}</div></div></div>
          <div className="grid g2">
            <Field label="Full name" hint={staff ? undefined : 'as in your passport'}><input className="input" required value={f.name} onChange={set('name')} /></Field>
            <Field label="Phone / WhatsApp"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
            {!staff && <Field label="Nationality"><input className="input" value={f.nationality} onChange={set('nationality')} /></Field>}
            {!staff && <Field label="Country of residence"><input className="input" value={f.country_of_residence} onChange={set('country_of_residence')} /></Field>}
          </div>
        </section>
        <section className="card form">
          <h3 className="mb0 row tight"><Icon name="bell" size={18} />Notifications</h3>
          <label className="check"><input type="checkbox" checked={f.email_notifications} onChange={(e) => setF({ ...f, email_notifications: e.target.checked })} /> {staff ? 'Email me when clients message me, upload documents, or a case or task is assigned to me' : 'Email me about new messages, document reviews and status changes'}</label>
          <p className="xs muted mb0">Security emails such as password resets are always sent.</p>
        </section>
        <section className="card form">
          <h3 className="mb0 row tight"><Icon name="lock" size={18} />Password</h3>
          <div className="grid g2">
            <Field label="Current password"><input className="input" type="password" autoComplete="current-password" value={f.currentPassword} onChange={set('currentPassword')} /></Field>
            <Field label="New password" hint="8+ characters"><input className="input" type="password" autoComplete="new-password" minLength={8} value={f.newPassword} onChange={set('newPassword')} /></Field>
          </div>
          <p className="xs muted mb0">Changing your password signs you out on other devices.</p>
        </section>
        <ErrorBox error={err} />
        <div><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
      </form>
    </div>
  );
}
