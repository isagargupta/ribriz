import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useFetch, Spinner, ErrorBox, Icon, Flag } from '../../components/ui.jsx';
import { useAuth } from '../../auth.jsx';
import { Logo } from '../../components/Layout.jsx';
import { UserMenu } from '../dashboard/Dashboard.jsx';
import { COMPANY } from '../../content.js';

export function AdminLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { data } = useFetch('/admin/stats', [pathname]);
  const attention = (data?.docsToReview || 0) + (data?.unreadMessages || 0);
  const links = [
    ['/admin', 'chart', 'Overview', 0, true],
    ['/admin/applications', 'folder', 'Applications', attention],
    ['/admin/leads', 'inbox', 'Leads', data?.newLeads || 0],
    ['/admin/team', 'briefcase', 'Team', 0],
    ['/admin/clients', 'users', 'Clients', 0],
    ['/admin/assessments', 'compass', 'Assessments', 0],
    ['/admin/programs', 'map', 'Programs', 0],
    ['/admin/emails', 'mail', 'Emails', data?.emailsFailed || 0],
  ];
  const cur = links.slice().reverse().find(([to]) => pathname.startsWith(to));
  useEffect(() => { document.title = `${cur?.[2] || 'Admin'} · ${COMPANY.name} admin`; }, [cur]);
  return (
    <div className="app">
      <aside className="app-side" aria-label="Admin navigation">
        <Logo to="/admin" />
        <div className="label" style={{ paddingTop: 4 }}>Case management</div>
        {links.map(([to, ic, l, c, end]) => <NavLink key={to} to={to} end={end}><Icon name={ic} size={18} />{l}{c > 0 && <span className="count">{c}</span>}</NavLink>)}
        <div className="side-foot">
          <Link to="/workspace"><Icon name="home" size={18} />My workspace</Link>
          <Link to="/"><Icon name="globe" size={18} />Public site</Link>
          <Link to="/dashboard"><Icon name="user" size={18} />Client view</Link>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-top">
          <div className="mobile-only"><Logo to="/admin" /></div>
          <div className="crumb hide-sm"><span>Admin</span><Icon name="chevronRight" size={14} /><b>{cur?.[2] || 'Overview'}</b></div>
          <div className="grow" />
          <Link to="/admin/applications?attention=1" className="btn subtle icon-only bell" aria-label={`${attention} items need attention`}><Icon name="bell" size={19} />{attention > 0 && <span className="count">{attention}</span>}</Link>
          <UserMenu user={user} admin />
        </header>
        <main className="app-content wide"><Outlet /></main>
      </div>
      <nav className="bottom-nav" aria-label="Admin">
        {links.slice(0, 4).map(([to, ic, l, c, end]) => <NavLink key={to} to={to} end={end}><Icon name={ic} size={20} />{l}{c > 0 && <span className="count">{c}</span>}</NavLink>)}
        <NavLink to="/admin/programs"><Icon name="menu" size={20} />More</NavLink>
      </nav>
    </div>
  );
}

export function AdminOverview() {
  const { data, error } = useFetch('/admin/stats');
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Spinner />;
  const maxP = Math.max(1, ...data.byProgram.map((x) => x.n));
  const maxS = Math.max(1, ...data.byStatus.map((x) => x.n));
  // last 6 months, filling gaps
  const months = [...Array(6)].map((_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); return d.toISOString().slice(0, 7); });
  const mMap = Object.fromEntries(data.monthly.map((m) => [m.month, m.n]));
  const maxM = Math.max(1, ...months.map((m) => mMap[m] || 0));
  const approvalRate = data.decided ? Math.round((data.approved / data.decided) * 100) + '%' : '—';

  return (
    <>
      <div className="page-head"><div><h1>Overview</h1><p>What needs your attention today.</p></div><Link to="/admin/applications?attention=1" className="btn primary sm"><Icon name="alert" size={15} />Needs attention ({data.docsToReview + data.unreadMessages})</Link></div>
      {data.emailMode === 'log' && (
        <div className="notice mb3 stack" style={{ display: 'grid', gap: 6 }}>
          {data.emailMode === 'log' && <div className="row tight top"><Icon name="mail" size={16} /><span><b>Email is in log-only mode</b> — messages are recorded in <Link to="/admin/emails">Emails</Link> but not delivered. Set <code>SMTP_HOST</code> (and credentials) to send for real.</span></div>}
        </div>
      )}
      <div className="grid g3 mb3">
        <div className="card stat"><div className="l"><span className="ic"><Icon name="folder" size={15} /></span>Active cases</div><div className="v">{data.activeCases}</div></div>
        <div className="card stat"><div className="l"><span className="ic"><Icon name="files" size={15} /></span>Documents awaiting review</div><div className="v">{data.docsToReview}</div></div>
        <div className="card stat"><div className="l"><span className="ic"><Icon name="message" size={15} /></span>Unread client messages</div><div className="v">{data.unreadMessages}</div></div>
        <div className="card stat"><div className="l"><span className="ic"><Icon name="inbox" size={15} /></span>New leads</div><div className="v">{data.newLeads}</div></div>
        <div className="card stat"><div className="l"><span className="ic"><Icon name="users" size={15} /></span>Registered clients</div><div className="v">{data.clients}</div></div>
        <div className="card stat"><div className="l"><span className="ic"><Icon name="checkCircle" size={15} /></span>Approval rate ({data.decided} decided)</div><div className="v">{approvalRate}</div></div>
      </div>
      <div className="grid g3">
        <div className="card">
          <h3>New applications</h3>
          <div className="cols">{months.map((m) => <div key={m}><span className="xs">{mMap[m] || 0}</span><div className="b" style={{ height: `${((mMap[m] || 0) / maxM) * 100}%` }} /><span className="m">{new Date(m + '-01').toLocaleDateString(undefined, { month: 'short' })}</span></div>)}</div>
        </div>
        <div className="card">
          <h3>Pipeline by status</h3>
          {!data.byStatus.length && <p className="muted small">No applications yet.</p>}
          {data.byStatus.map((s) => <div key={s.status} className="hbar"><span className="small">{s.label}</span><div className="track"><div style={{ width: `${(s.n / maxS) * 100}%` }} /></div><b>{s.n}</b></div>)}
        </div>
        <div className="card">
          <h3>Top programs</h3>
          {!data.byProgram.length && <p className="muted small">No applications yet.</p>}
          {data.byProgram.map((p) => <div key={p.name} className="hbar"><span className="small" title={p.name} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><Flag code={p.country_code} size={16} /> {p.name}</span><div className="track"><div style={{ width: `${(p.n / maxP) * 100}%`, background: 'var(--accent)' }} /></div><b>{p.n}</b></div>)}
        </div>
      </div>
      <p className="small muted mt3">{data.assessments30d} eligibility checks completed in the last 30 days · <Link to="/admin/assessments">view</Link></p>
    </>
  );
}
