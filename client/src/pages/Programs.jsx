import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useFetch, ProgramCard, Empty, Icon, Flag, ROUTE_LABELS, minimumOf, brief } from '../components/ui.jsx';
import Reveal, { SplitTitle } from '../components/Reveal.jsx';
import { ROUTES, COMPANY, PHOTOS, countryPhoto } from '../content.js';

const SLIDES = ['PT', 'IT', 'HR', 'ES', 'GR'];
const rank = (a, b) => (a.status === 'closed') - (b.status === 'closed') || (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || a.country.localeCompare(b.country);

function useCycle(n, ms, on) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!on || n < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), ms);
    return () => clearTimeout(t);
  }, [i, n, ms, on]);
  return i;
}

export default function Programs() {
  const [sp, setSp] = useSearchParams();
  const type = sp.get('type') || '';
  const country = sp.get('country') || '';
  const [q, setQ] = useState('');
  const [view, setView] = useState('cards');
  const { data, error } = useFetch('/programs');
  const all = data?.programs || [];
  const countries = useMemo(() => {
    const m = new Map();
    all.forEach((p) => { const c = m.get(p.country_code) || { code: p.country_code, name: p.country, n: 0 }; c.n += p.status !== 'closed'; m.set(p.country_code, c); });
    return [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  }, [all]);
  const list = all.filter((p) => (!type || p.route_type === type) && (!country || p.country_code === country)
    && (!q || `${p.name} ${p.country} ${p.summary}`.toLowerCase().includes(q.toLowerCase()))).sort(rank);
  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const route = ROUTES.find((r) => r.id === type);
  const countryName = countries.find((c) => c.code === country)?.name;
  const slide = useCycle(SLIDES.length, 6500, !country);
  const heroCodes = country ? [country] : SLIDES;

  const title = countryName ? `Visas for *${countryName}*` : route ? route.title : 'Relocation routes';
  const lede = route ? route.blurb : countryName
    ? `${countries.find((c) => c.code === country)?.n || ''} open residence routes, with income thresholds, timelines and the path to permanent residence side by side.`
    : `The visa programmes we use for relocation. ${all.length || 25} routes across ${countries.length || 12} countries, for clients from India and Nepal.`;
  useEffect(() => { document.title = `${countryName ? `Visas for ${countryName}` : route ? route.title : 'Visa programmes'} — ${COMPANY.name}`; }, [countryName, route]);

  return (
    <>
      <section className="ph ph-list" key={country || 'all'}>
        <div className="hp-slides" aria-hidden>
          {heroCodes.map((c, i) => <div key={c} className={`hp-slide ${(country ? 0 : slide) === i ? 'on' : ''}`} style={{ backgroundImage: `url(${countryPhoto(c, 2000)})` }} />)}
        </div>
        <div className="ph-shade" aria-hidden />
        <div className="container ph-inner">
          <nav className="crumbs light hp-in" style={{ '--d': 0 }} aria-label="Breadcrumb"><Link to="/">Home</Link><span className="crumb-sep">/</span><Link to="/relocation">Relocation</Link><span className="crumb-sep">/</span>{countryName || route ? <Link to="/programs">Routes</Link> : 'Routes'}{(countryName || route) && <><span className="crumb-sep">/</span>{countryName || route.title}</>}</nav>
          <SplitTitle key={title} text={title} className="ph-title" delay={1} />
          <p className="ph-lede hp-in" style={{ '--d': 7 }}>{lede}</p>
        </div>
        <div className="container ph-foot hp-in" style={{ '--d': 9 }}>
          <span key={slide}><Icon name="mapPin" size={14} />{PHOTOS[heroCodes[country ? 0 : slide]]?.place}</span>
          <Link to="/assessment" className="tlink light">Not sure? Check your eligibility <Icon name="arrowRight" size={14} /></Link>
        </div>
      </section>

      <section className="rail-wrap">
        <div className="container">
          <div className="rail" role="list" aria-label="Countries">
            <button role="listitem" className={`rail-item all ${!country ? 'on' : ''}`} onClick={() => set('country', '')}>
              <span className="rail-img rail-all"><Icon name="globe" size={22} /></span>
              <span className="rail-txt"><b>All countries</b><small>{all.length} programmes</small></span>
            </button>
            {countries.map((c, i) => (
              <button key={c.code} role="listitem" className={`rail-item ${country === c.code ? 'on' : ''}`} style={{ '--i': i }} onClick={() => set('country', country === c.code ? '' : c.code)}>
                <span className="rail-img"><img src={countryPhoto(c.code, 900)} alt="" loading="lazy" /></span>
                <span className="rail-txt"><b><Flag code={c.code} size={14} />{c.name}</b><small>{c.n} route{c.n === 1 ? '' : 's'}</small></span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="filterbar">
        <div className="container">
          <div className="tabs-line" role="tablist" aria-label="Situation">
            <button role="tab" aria-selected={!type} className={!type ? 'on' : ''} onClick={() => set('type', '')}>All situations</button>
            {Object.entries(ROUTE_LABELS).map(([k, l]) => <button key={k} role="tab" aria-selected={type === k} className={type === k ? 'on' : ''} onClick={() => set('type', k)}>{l}</button>)}
          </div>
          <div className="fb-tools">
            <label className="fb-search"><Icon name="search" size={16} /><input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search programmes" /></label>
            <div className="seg" role="group" aria-label="View">
              <button className={view === 'cards' ? 'on' : ''} onClick={() => setView('cards')} aria-label="Cards"><Icon name="grid" size={15} /></button>
              <button className={view === 'table' ? 'on' : ''} onClick={() => setView('table')} aria-label="Compare table"><Icon name="list" size={15} /></button>
            </div>
          </div>
        </div>
      </div>

      <div className="container list-sec">
        <div className="list-count"><span className="mono">{String(list.length).padStart(2, '0')}</span> programme{list.length === 1 ? '' : 's'}{countryName && <> in <b>{countryName}</b></>}{route && <> for <b>{route.title.toLowerCase()}</b></>}
          {(type || country || q) && <button className="clear" onClick={() => { setQ(''); setSp(new URLSearchParams(), { replace: true }); }}>Clear filters <Icon name="x" size={13} /></button>}
        </div>
        {error && <div className="error">{error}</div>}
        {!data ? <div className="pgrid">{[...Array(6)].map((_, i) => <div key={i} className="skeleton" style={{ height: 420 }} />)}</div>
          : !list.length ? <div className="card"><Empty icon="search" title="No programmes match">Try another country or clear the filters.</Empty></div>
          : view === 'cards' ? <div className="pgrid" key={`${type}${country}`}>{list.map((p, i) => <ProgramCard key={p.slug} p={p} i={i} />)}</div> : (
          <div className="ptable" key={`${type}${country}`}>
            <div className="ptable-row head"><span>Country</span><span>Programme</span><span>Minimum</span><span>First permit</span><span>Processing</span><span /></div>
            {list.map((p, i) => (
              <Link key={p.slug} to={`/programs/${p.slug}`} className="ptable-row" style={{ '--i': i }}>
                <span className="country"><Flag code={p.country_code} size={20} />{p.country}</span>
                <span className="name">{p.name}{p.status === 'closed' && <span className="badge red" style={{ marginLeft: 8 }}>Closed</span>}<small>{p.summary}</small></span>
                <span className="fig min">{minimumOf(p).v}</span>
                <span className="fig hide-md">{brief(p.duration)}</span>
                <span className="fig hide-md">{brief(p.processing_time)}</span>
                <Icon name="arrowRight" size={16} />
              </Link>
            ))}
          </div>
        )}
      </div>

      <section className="pd-closing">
        <img src={countryPhoto('work', 2000)} alt="" aria-hidden loading="lazy" />
        <div className="container">
          <Reveal>
            <span className="eyebrow light">Eligibility check · 3 minutes</span>
            <h2>Not sure which route fits? We’ll rank them for you.</h2>
            <div className="h-cta">
              <Link to="/assessment" className="btn lg hp-btn">Check my eligibility <Icon name="arrowRight" size={17} className="icon-move" /></Link>
              <Link to="/contact?source=consultation" className="tlink light">Talk to an advisor</Link>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
