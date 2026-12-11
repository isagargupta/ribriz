import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useFetch, Empty, Icon, Flag, ROUTE_ICON, ROUTE_LABELS, ProgramCard, brief, eur, toDate } from '../components/ui.jsx';
import Reveal, { SplitTitle } from '../components/Reveal.jsx';
import { useAuth } from '../auth.jsx';
import { COMPANY, programPhoto, programPlace } from '../content.js';

const first = (s, sep = '·') => (s || '—').split(sep)[0].trim();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const SECTIONS = [['overview', 'Overview'], ['eligibility', 'Who qualifies'], ['documents', 'Documents'], ['process', 'How it works']];

/** Highlights the sub-nav link for the section currently on screen. */
function useActiveSection(ids, ready) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean);
    if (!els.length || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-140px 0px -55% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ids.join(), ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return active;
}

/** Slow parallax drift for a hero photo. */
function useDrift() {
  const ref = useRef(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (ref.current) ref.current.style.transform = `translate3d(0, ${Math.min(scrollY, 900) * 0.28}px, 0)`; }); };
    on(); addEventListener('scroll', on, { passive: true });
    return () => { removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, []);
  return ref;
}

function Section({ id, n, title, aside, children }) {
  return (
    <section id={id} className="pd-sec">
      <Reveal className="pd-sec-head">
        <span className="pd-no">{String(n).padStart(2, '0')}</span>
        <h2>{title}</h2>
        {aside && <p>{aside}</p>}
      </Reveal>
      <Reveal className="pd-sec-body" delay={80}>{children}</Reveal>
    </section>
  );
}

export default function ProgramDetail() {
  const { slug } = useParams();
  const { data, error } = useFetch(`/programs/${slug}`, [slug]);
  const { user } = useAuth();
  const drift = useDrift();
  const active = useActiveSection(SECTIONS.map((s) => s[0]), data?.program?.slug);
  useEffect(() => { if (data?.program) document.title = `${data.program.name} — ${COMPANY.name}`; }, [data]);

  if (error) return (
    <section className="ph ph-short"><div className="ph-shade" /><div className="container ph-inner">
      <h1>Programme not found</h1><Link to="/programs" className="tlink light">Back to all programmes <Icon name="arrowRight" size={15} /></Link>
    </div></section>
  );
  if (!data) return <section className="ph" aria-busy="true"><div className="ph-shade" /></section>;

  const p = data.program;
  const closed = p.status === 'closed';
  const startUrl = `/dashboard/new?program=${p.slug}`;
  const applyUrl = user ? startUrl : `/register?next=${encodeURIComponent(startUrl)}`;
  const place = programPlace(p);
  const required = p.documents.filter((d) => d.required);
  const optional = p.documents.filter((d) => !d.required);
  const min = p.min_monthly_income_eur ? { k: 'Minimum income', v: `${eur(p.min_monthly_income_eur)}`, u: 'per month' } : p.min_investment_eur ? { k: 'Investment from', v: eur(p.min_investment_eur), u: 'minimum' } : { k: 'Threshold', v: 'Case by case', u: '' };
  const steps = [
    ['Eligibility review', `We check your income, contracts and history against the ${p.country} rules and confirm this is the right route before you pay any government fee.`, 'Week 1'],
    ['Documents', `You get a personal checklist of ${required.length} required documents. Upload each one in your portal; we review it and tell you exactly what to fix.`, 'Weeks 1–4'],
    ['Filing', `We prepare the forms and cover letter, book the appointment and file. Typical processing: ${first(p.processing_time, ',').toLowerCase()}.`, (p.processing_time || '').match(/^[\d–\- ]+(days|weeks|months)/i)?.[0] || 'After documents'],
    ['Arrival & residence', `${first(p.duration)}. ${p.renewal ? `${p.renewal}.` : ''}`, 'On arrival'],
  ];

  return (
    <>
      <section className="ph" key={p.slug}>
        <div className="ph-img" ref={drift} aria-hidden><div style={{ backgroundImage: `url(${programPhoto(p, 2000)})` }} /></div>
        <div className="ph-shade" aria-hidden />
        <div className="container ph-inner">
          <nav className="crumbs light hp-in" style={{ '--d': 0 }} aria-label="Breadcrumb"><Link to="/">Home</Link><span className="crumb-sep">/</span><Link to="/relocation">Relocation</Link><span className="crumb-sep">/</span><Link to={`/programs?country=${p.country_code}`}>{p.country}</Link></nav>
          <div className="ph-tags hp-in" style={{ '--d': 1 }}>
            <span className="ph-tag"><Flag code={p.country_code} size={16} />{p.country}</span>
            <span className="ph-tag"><Icon name={ROUTE_ICON[p.route_type]} size={14} />{ROUTE_LABELS[p.route_type]}</span>
            {closed && <span className="ph-tag warn">Closed to new applicants</span>}
          </div>
          <SplitTitle text={p.name} className="ph-title" delay={2} />
          <p className="ph-lede hp-in" style={{ '--d': 8 }}>{p.summary}</p>
          <div className="h-cta hp-in" style={{ '--d': 10 }}>
            {closed ? <Link to="/assessment" className="btn lg hp-btn">Find an alternative route <Icon name="arrowRight" size={17} className="icon-move" /></Link>
              : <Link to={applyUrl} className="btn lg hp-btn">Start my application <Icon name="arrowRight" size={17} className="icon-move" /></Link>}
            <Link to="/assessment" className="tlink light">Check if I qualify</Link>
          </div>
        </div>
        <div className="container ph-foot hp-in" style={{ '--d': 12 }}>
          <span><Icon name="mapPin" size={14} />{place}</span>
          <span className="mono">Reviewed {toDate(p.updated_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</span>
        </div>
      </section>

      <div className="container">
        <div className="ph-stats">
          <div><span className="k">{min.k}</span><span className="v">{min.v}</span><span className="u">{min.u}</span></div>
          <div><span className="k">First permit</span><span className="v">{cap(first(first(p.duration), '(').replace(/^[^:]+:\s*/, ''))}</span></div>
          <div><span className="k">Processing</span><span className="v">{brief(p.processing_time)}</span></div>
          <div><span className="k">Permanent residence</span><span className="v">{/^yes/i.test(p.path_to_pr || '') ? (p.path_to_pr.match(/(\d+)\s*years?/)?.[1] ? `After ${p.path_to_pr.match(/(\d+)\s*years?/)[1]} years` : 'Yes') : (first(p.path_to_pr, '—') || '—')}</span></div>
        </div>
      </div>

      <nav className="subnav" aria-label="On this page">
        <div className="container">
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className={active === id ? 'on' : ''}>{label}</a>)}
          <span className="grow" />
          {!closed && <Link to={applyUrl} className="btn sm primary subnav-cta">Apply <Icon name="arrowRight" size={14} /></Link>}
        </div>
      </nav>

      <div className="container pd">
        <div className="pd-main">
          <Section id="overview" n={1} title="Overview">
            {!!p.highlights?.length && <ul className="pd-highlights">{p.highlights.map((h) => <li key={h}><Icon name="check" size={15} stroke={2.4} />{h}</li>)}</ul>}
            <dl className="pd-facts">
              <dt>Income or investment</dt><dd>{p.income_requirement || '—'}</dd>
              <dt>Duration</dt><dd>{p.duration || '—'}</dd>
              <dt>Renewal</dt><dd>{p.renewal || '—'}</dd>
              <dt>Permanent residence</dt><dd>{p.path_to_pr || '—'}</dd>
              <dt>Physical presence</dt><dd>{p.presence || '—'}</dd>
              {p.gov_fee && <><dt>Government fees</dt><dd>{p.gov_fee}, paid directly to the authorities</dd></>}
              <dt>Family</dt><dd>{p.family_allowed ? 'Spouse or partner and children can usually be included in the application.' : 'Dependants cannot be included on this route.'}</dd>
              {p.tax_note && <><dt>Tax</dt><dd>{p.tax_note}</dd></>}
            </dl>
            {p.caveats && <blockquote className="pd-note"><span className="eyebrow">Good to know</span>{p.caveats}</blockquote>}
            <p className="xs muted mt3 mb0">Indicative information, last reviewed {toDate(p.updated_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}. We confirm every requirement with the {p.official_url ? <a href={p.official_url} target="_blank" rel="noreferrer noopener">official source</a> : 'official source'} before filing.</p>
          </Section>

          <Section id="eligibility" n={2} title="Who qualifies" aside="You need to meet every point below. We check each one with you before anything is filed.">
            <ol className="pd-reqs">{p.requirements.map((r) => <li key={r}>{r}</li>)}</ol>
          </Section>

          <Section id="documents" n={3} title="Documents you’ll need" aside={`${required.length} required${optional.length ? `, ${optional.length} optional` : ''}. Foreign public documents usually need an apostille and a sworn translation.`}>
            <ul className="pd-docs">
              {p.documents.map((d, i) => (
                <li key={d.key}>
                  <span className="mono">{String(i + 1).padStart(2, '0')}</span>
                  <span><b>{d.label}{!d.required && <em> optional</em>}</b>{d.hint && <small>{d.hint}</small>}</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="process" n={4} title="How it works with us" aside="One case manager from first call to residence card. You follow every step in your client portal.">
            <ol className="pd-steps">
              {steps.map(([t, d, when], i) => <li key={t} style={{ '--i': i }}><span className="pd-step-n">{i + 1}</span><div><b>{t}</b><p>{d}</p></div><span className="pd-when mono">{when}</span></li>)}
            </ol>
          </Section>

        </div>

        <aside className="pd-aside">
          <div className="apply">
            {closed ? (
              <>
                <span className="eyebrow light">Route closed</span>
                <h3>This programme isn’t taking new applications</h3>
                <p>Take the eligibility check and we’ll rank the routes that are still open for you.</p>
                <Link to="/assessment" className="btn lg block hp-btn">Find alternatives</Link>
              </>
            ) : (
              <>
                <span className="eyebrow light">Apply with an advisor</span>
                <h3>One case manager, from first call to residence card</h3>
                <ul className="apply-list">
                  <li><Icon name="check" size={15} />Personal document checklist</li>
                  <li><Icon name="check" size={15} />Every file reviewed before filing</li>
                  <li><Icon name="check" size={15} />Forms, cover letter and booking</li>
                  <li><Icon name="check" size={15} />Track everything in your portal</li>
                </ul>
                <Link to={applyUrl} className="btn lg block hp-btn">Start my application <Icon name="arrowRight" size={16} className="icon-move" /></Link>
                <Link to="/assessment" className="tlink light apply-alt">Check if I qualify first <Icon name="arrowRight" size={14} /></Link>
              </>
            )}
          </div>
          <Link to={`/contact?interest=${p.slug}`} className="ask">
            <Icon name="message" size={18} />
            <span><b>Questions about this visa?</b><small>An advisor replies within one working day.</small></span>
            <Icon name="arrowRight" size={16} />
          </Link>
        </aside>
      </div>

      {!!data.related.length && (
        <section className="sec related">
          <div className="container">
            <Reveal className="sec-head"><h2>Similar routes worth comparing</h2><p>Same situation, different country. Thresholds and timelines vary more than you’d expect.</p></Reveal>
            <div className="pgrid">{data.related.slice(0, 3).map((r, i) => <ProgramCard key={r.slug} p={r} i={i} />)}</div>
          </div>
        </section>
      )}

      <section className="pd-closing">
        <img src={programPhoto(p, 2000)} alt="" aria-hidden loading="lazy" />
        <div className="container">
          <Reveal>
            <span className="eyebrow light">{place}</span>
            <h2>Ready to start your {p.country} application?</h2>
            <div className="h-cta">
              <Link to={closed ? '/assessment' : applyUrl} className="btn lg hp-btn">{closed ? 'Find an alternative' : 'Start my application'} <Icon name="arrowRight" size={17} className="icon-move" /></Link>
              <Link to="/contact?source=consultation" className="tlink light">Book a consultation</Link>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
