import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth.jsx';
import { useFetch, Spinner, ErrorBox, Icon, Flag, Empty, ago, toDate, initials, firstName } from '../../components/ui.jsx';
import { Logo } from '../../components/Layout.jsx';
import { UserMenu } from '../dashboard/Dashboard.jsx';
import { COMPANY } from '../../content.js';
import { TaskRow, TaskForm, dueLabel } from './Tasks.jsx';

export function WorkspaceLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { data } = useFetch('/workspace/summary', [pathname]);
  const attention = (data?.docsToReview || 0) + (data?.unread || 0);
  const links = [
    ['/workspace', 'home', 'Today', 0, true],
    ['/workspace/cases', 'folder', 'My cases', attention],
    ['/workspace/tasks', 'list', 'Tasks', data?.tasksDue || 0],
    ['/workspace/leads', 'inbox', 'Leads', data?.leadsUnclaimed || 0],
    ['/workspace/team', 'users', 'Team', 0],
  ];
  const cur = links.slice().reverse().find(([to]) => pathname.startsWith(to)) || (pathname.startsWith('/workspace/profile') ? [0, 0, 'Account settings'] : null);
  useEffect(() => { document.title = `${cur?.[2] || 'Workspace'} · ${COMPANY.name} workspace`; }, [cur]);
  return (
    <div className="app ws">
      <aside className="app-side" aria-label="Workspace navigation">
        <Logo to="/workspace" />
        <div className="ws-me">
          <span className="avatar">{initials(user.name)}</span>
          <div><b>{user.name}</b><small>{user.job_title || (user.role === 'admin' ? 'Administrator' : 'Team member')}</small></div>
        </div>
        <div className="label">Workspace</div>
        {links.map(([to, ic, l, c, end]) => <NavLink key={to} to={to} end={end}><Icon name={ic} size={18} />{l}{c > 0 && <span className="count">{c}</span>}</NavLink>)}
        <div className="side-foot">
          {user.role === 'admin' && <Link to="/admin"><Icon name="layers" size={18} />Admin console</Link>}
          <Link to="/workspace/profile"><Icon name="settings" size={18} />Account settings</Link>
          <Link to="/"><Icon name="globe" size={18} />Public site</Link>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-top">
          <div className="mobile-only"><Logo to="/workspace" /></div>
          <div className="crumb hide-sm"><span>Workspace</span><Icon name="chevronRight" size={14} /><b>{cur?.[2] || 'Today'}</b></div>
          <div className="grow" />
          <Link to="/workspace/cases?attention=1" className="btn subtle icon-only bell" aria-label={`${attention} items need attention`}><Icon name="bell" size={19} />{attention > 0 && <span className="count">{attention}</span>}</Link>
          <UserMenu user={user} workspace />
        </header>
        <main className="app-content wide"><Outlet /></main>
      </div>
      <nav className="bottom-nav" aria-label="Workspace">
        {links.slice(0, 5).map(([to, ic, l, c, end]) => <NavLink key={to} to={to} end={end}><Icon name={ic} size={20} />{l}{c > 0 && <span className="count">{c}</span>}</NavLink>)}
      </nav>
    </div>
  );
}

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

export function Today() {
  const { user } = useAuth();
  const { data, error, setData } = useFetch('/workspace/summary');
  const { data: team } = useFetch('/workspace/team');
  const [task, setTask] = useState(null);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Spinner />;
  const setTasks = (fn) => setData((d) => ({ ...d, tasks: fn(d.tasks) }));
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const stats = [
    ['folder', 'Open cases', data.myCases, '/workspace/cases'],
    ['files', 'Documents to review', data.docsToReview, '/workspace/cases?attention=1'],
    ['message', 'Unread client messages', data.unread, '/workspace/cases?attention=1'],
    ['list', 'Tasks due', data.tasksDue, '/workspace/tasks'],
  ];
  return (
    <>
      <div className="ws-hello">
        <span className="eyebrow">{date}</span>
        <h1>{greeting()}, {firstName(user.name)}.</h1>
        <p>{data.attention.length || data.tasksDue ? `${data.attention.length ? `${data.attention.length} case${data.attention.length > 1 ? 's' : ''} waiting on you` : ''}${data.attention.length && data.tasksDue ? ' and ' : ''}${data.tasksDue ? `${data.tasksDue} task${data.tasksDue > 1 ? 's' : ''} due` : ''}.` : 'Nothing is waiting on you right now.'}</p>
      </div>

      <div className="ws-stats mb3">
        {stats.map(([ic, l, v, to]) => <Link key={l} to={to} className={`card stat ${v ? 'hot' : ''}`}><div className="l"><span className="ic"><Icon name={ic} size={15} /></span>{l}</div><div className="v">{v}</div></Link>)}
      </div>

      <div className="ws-grid">
        <div className="stack" style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
          <section className="card">
            <div className="card-title"><h3>Waiting on you</h3><Link to="/workspace/cases?attention=1" className="small">All <Icon name="arrowRight" size={14} /></Link></div>
            {!data.attention.length ? <p className="small muted mb0">No unread messages or documents to review on your cases.</p> : (
              <div className="ws-list">
                {data.attention.map((a) => (
                  <Link key={a.id} to={`/workspace/cases/${a.id}${a.unread ? '?tab=messages' : ''}`} className="ws-item">
                    <Flag code={a.country_code} size={22} />
                    <span className="grow"><b>{a.client_name}</b><small>{a.ref} · {a.program_name}</small></span>
                    {a.unread > 0 && <span className="badge accent">{a.unread} message{a.unread > 1 ? 's' : ''}</span>}
                    {a.docs_pending > 0 && <span className="badge blue">{a.docs_pending} to review</span>}
                    <Icon name="chevronRight" size={16} className="faint" />
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="card task-card">
            <div className="card-title"><h3>My tasks</h3><span className="row tight"><button className="btn link sm" onClick={() => setTask('new')}><Icon name="plus" size={14} />Add</button><Link to="/workspace/tasks" className="small">All <Icon name="arrowRight" size={14} /></Link></span></div>
            {!data.tasks.length ? <p className="small muted mb0">No open tasks. Add one, or a colleague can assign you one.</p>
              : data.tasks.map((t) => <TaskRow key={t.id} t={t} onOpen={setTask} onChange={(x) => setTasks((l) => l.map((y) => (y.id === x.id ? x : y)))} />)}
          </section>
        </div>

        <div className="stack" style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
          <section className="card">
            <div className="card-title"><h3>Target dates</h3><span className="xs muted">next 60 days</span></div>
            {!data.upcoming.length ? <p className="small muted mb0">No client move dates coming up.</p> : (
              <div className="ws-list">
                {data.upcoming.map((a) => {
                  const d = dueLabel(a.target_date);
                  return (
                    <Link key={a.id} to={`/workspace/cases/${a.id}`} className="ws-item">
                      <span className="ws-date"><b>{toDate(a.target_date).getDate()}</b>{toDate(a.target_date).toLocaleDateString(undefined, { month: 'short' })}</span>
                      <span className="grow"><b>{a.client_name}</b><small>{a.status_label}</small></span>
                      <span className={`task-due ${d.c}`}>{d.t}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-title"><h3>Leads</h3><Link to="/workspace/leads?view=unclaimed" className="small">Open <Icon name="arrowRight" size={14} /></Link></div>
            <div className="ws-lead-row">
              <div><b>{data.leadsUnclaimed}</b><span>new and unclaimed</span></div>
              <div><b>{data.myLeads}</b><span>in progress with you</span></div>
            </div>
          </section>

          <section className="card">
            <h3 className="mb2">Recent activity on your cases</h3>
            {!data.activity.length ? <p className="small muted mb0">Nothing yet.</p> : (
              <ul className="ws-feed">
                {data.activity.map((e) => (
                  <li key={e.id}><Link to={`/workspace/cases/${e.application_id}`}><b>{e.actor_name || 'System'}</b> {e.message.charAt(0).toLowerCase() + e.message.slice(1)}</Link><small>{e.client_name} · {ago(e.created_at)}</small></li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
      {task && <TaskForm task={task === 'new' ? null : task} team={team?.team} onClose={() => setTask(null)}
        onSaved={(t) => setTasks((l) => (t.assigned_to !== user.id || t.done_at ? l.filter((x) => x.id !== t.id) : l.some((x) => x.id === t.id) ? l.map((x) => (x.id === t.id ? t : x)) : [...l, t]))}
        onDeleted={(t) => setTasks((l) => l.filter((x) => x.id !== t.id))} />}
    </>
  );
}

export function Team() {
  const { data, error } = useFetch('/workspace/team');
  const { user } = useAuth();
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Spinner />;
  return (
    <>
      <div className="page-head"><div><h1>Team</h1><p>Who’s who, and how much each person is carrying.</p></div>{user.role === 'admin' && <Link to="/admin/team" className="btn ghost sm"><Icon name="settings" size={15} />Manage team</Link>}</div>
      {!data.team.length ? <div className="card"><Empty icon="users" title="No team members yet" /></div> : (
        <div className="ws-team">
          {data.team.map((m) => (
            <div key={m.id} className="card ws-person">
              <span className="avatar lg">{initials(m.name)}</span>
              <div className="grow" style={{ minWidth: 0 }}>
                <b>{m.name}{m.id === user.id && <span className="xs muted"> (you)</span>}</b>
                <small>{m.job_title || (m.role === 'admin' ? 'Administrator' : 'Team member')}</small>
                <a href={`mailto:${m.email}`} className="xs">{m.email}</a>{m.phone && <span className="xs muted"> · {m.phone}</span>}
              </div>
              <div className="ws-load"><span><b>{m.open_cases}</b>cases</span><span><b>{m.open_tasks}</b>tasks</span></div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

