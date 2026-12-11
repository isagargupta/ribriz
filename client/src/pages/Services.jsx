import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { COMPANY, ROUTES, SERVICES, photo } from '../content.js';
import { useFetch } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

function Page({ kicker, title, lede, shot, place, children }) {
  useEffect(() => { document.title = `${title} — ${COMPANY.name}`; }, [title]);
  return (
    <div className="clean">
      <section className="clean-hero slim">
        <div className="container hero-grid">
          <div>
            <p className="eyebrow">{kicker}</p>
            <h1>{title}</h1>
            <p className="lede">{lede}</p>
          </div>
          <figure className="shot">
            <img src={photo(shot, 1400)} alt={place} />
            <figcaption>{place}</figcaption>
          </figure>
        </div>
      </section>
      {children}
    </div>
  );
}

function Other({ id }) {
  return (
    <section className="clean-block alt">
      <div className="container">
        <p className="eyebrow">Also</p>
        <div className="svc-grid">
          {SERVICES.filter((s) => s.id !== id).map((s) => (
            <Link key={s.id} to={s.path} className="svc">
              <img src={photo(s.photo, 900)} alt="" />
              <span className="svc-body">
                <h3>{s.title}</h3>
                <p>{s.summary}</p>
                <span className="svc-go">Read more <Icon name="arrowRight" size={15} /></span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Relocation() {
  const { data } = useFetch('/programs');
  const programs = (data?.programs || []).filter((p) => p.status !== 'closed');
  const countries = new Set(programs.map((p) => p.country_code)).size;

  return (
    <Page
      kicker="Service 01 · India and Nepal"
      title="Relocation"
      lede="A visa to move to Europe. We use the route that matches how you earn — remote work, a company, a startup, investment, or passive income — and prepare the file before it goes to a consulate."
      shot="pt"
      place="Lisbon, Portugal"
    >
      <section className="clean-block">
        <div className="container">
          <div className="clean-head">
            <p className="eyebrow">Routes we handle</p>
            <h2>{programs.length ? `${programs.length} open programmes in ${countries} countries.` : 'The routes we handle.'}</h2>
            <p className="lede">Pick the situation closest to yours. Each page lists the income or investment threshold, the documents, and the official source.</p>
          </div>
          <div className="route-list">
            {ROUTES.map((r) => (
              <Link key={r.id} to={`/programs?type=${r.id}`} className="route-row">
                <img src={photo(r.photo, 900)} alt="" />
                <div>
                  <b>{r.title}</b>
                  <span>{r.blurb}</span>
                </div>
                <span className="svc-go">{r.place} <Icon name="arrowRight" size={15} /></span>
              </Link>
            ))}
          </div>
          <div className="clean-actions">
            <Link className="btn primary" to="/programs">Browse every programme</Link>
            <Link className="btn ghost" to="/assessment">Check which route fits</Link>
            <Link className="btn ghost" to="/contact?service=relocation">Ask about relocation</Link>
          </div>
        </div>
      </section>
      <Other id="relocation" />
    </Page>
  );
}

export function Residence() {
  return (
    <Page
      kicker="Service 02 · Already in Europe"
      title="TRC / PRC"
      lede="You are already in Europe and need a residence card. We examine your current stay and prepare either a temporary card (TRC) or a permanent card (PRC) — whichever the rules actually allow."
      shot="fr"
      place="Paris, France"
    >
      <section className="clean-block">
        <div className="container two">
          <article className="svc static">
            <img src={photo('it', 900)} alt="Rome, where a temporary card is often the first permit" />
            <span className="svc-body">
              <span className="svc-no">TRC</span>
              <h3>Temporary residence card</h3>
              <p>A card for a fixed period: work, study, family, or another legal stay that can be extended. It is the usual first card, not permanent status.</p>
            </span>
          </article>
          <article className="svc static">
            <img src={photo('mt', 900)} alt="Valletta, a city where long-term residence is settled" />
            <span className="svc-body">
              <span className="svc-no">PRC</span>
              <h3>Permanent residence card</h3>
              <p>A long-term or permanent card after you have already lived in the country legally. Time, income and a clean record usually all have to be in place first.</p>
            </span>
          </article>
        </div>
      </section>
      <section className="clean-block alt">
        <div className="container clean-split">
          <div>
            <p className="eyebrow">What we do</p>
            <h2>We start from where you are, not from a template.</h2>
          </div>
          <ol className="steps-plain">
            <li><b>Current status.</b><span>Visa, visa-free stay, student permit, work permit, or an expired card. The country matters as much as the passport.</span></li>
            <li><b>Which card applies.</b><span>We say TRC, PRC, or neither — and why. If the timing is wrong, we tell you to wait.</span></li>
            <li><b>The file.</b><span>The checklist, translations and the submission path for that country. The immigration office still makes the decision.</span></li>
          </ol>
        </div>
      </section>
      <section className="clean-end">
        <div className="container">
          <h2>Tell us the country and the card you hold now.</h2>
          <p>Indian and Nepali clients already in Europe. A short note is enough to start.</p>
          <Link className="btn primary" to="/contact?service=trc">Ask about a residence card <Icon name="arrowRight" size={16} /></Link>
        </div>
      </section>
      <Other id="trc" />
    </Page>
  );
}

const ROLES = [
  ['Software', 'Engineering, QA, DevOps and support for product and IT companies.', 'de-frankfurt'],
  ['Data', 'Analysis, engineering and reporting roles inside larger teams.', 'de'],
  ['Corporate IT', 'Internal systems, business analysis and operations next to the tech team.', 'es-madrid'],
  ['Internships', 'Fixed-term internships in the same kinds of companies, when the visa allows it.', 'ee'],
];

export function Vacancies() {
  return (
    <Page
      kicker="Service 03 · India and Nepal"
      title="Vacancies and internships"
      lede="IT jobs and related corporate roles. We introduce Indian and Nepali candidates to vacancies and internships, and we say plainly when a role and a visa do not fit together."
      shot="de-frankfurt"
      place="Frankfurt, Germany"
    >
      <section className="clean-block">
        <div className="container">
          <div className="clean-head">
            <p className="eyebrow">Where we look</p>
            <h2>Technology companies and the teams beside them.</h2>
          </div>
          <div className="role-grid">
            {ROLES.map(([t, d, id]) => (
              <article key={t} className="svc static">
                <img src={photo(id, 900)} alt="" />
                <span className="svc-body">
                  <h3>{t}</h3>
                  <p>{d}</p>
                </span>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="clean-block alt">
        <div className="container clean-split">
          <div>
            <p className="eyebrow">How a search works</p>
            <h2>A profile first. A vacancy second.</h2>
          </div>
          <ol className="steps-plain">
            <li><b>Your background.</b><span>Role, years, stack or function, and whether you need a visa or you are already in Europe.</span></li>
            <li><b>A realistic list.</b><span>Vacancies or internships we can actually discuss. We do not send you to roles you cannot take.</span></li>
            <li><b>The employer and the permit.</b><span>If a company wants to proceed, relocation or a residence card is a separate step — we handle that too.</span></li>
          </ol>
        </div>
      </section>
      <section className="clean-end">
        <div className="container">
          <h2>Send a short profile.</h2>
          <p>Role you want, years of experience, and whether you are in India, Nepal, or already in Europe.</p>
          <Link className="btn primary" to="/contact?service=vacancy">Send your profile <Icon name="arrowRight" size={16} /></Link>
        </div>
      </section>
      <Other id="vacancies" />
    </Page>
  );
}
