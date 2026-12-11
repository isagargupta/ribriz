import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { COMPANY, FAQ, PHOTOS, SERVICES, photo } from '../content.js';
import Icon from '../components/Icon.jsx';

const PLACES = ['PT', 'IT', 'ES', 'GR'];
const STEPS = [
  ['Tell us which one', 'Relocation, a residence card, or a role. Say where you are now.'],
  ['We examine it', 'You get a straight answer: this fits, this does not, or wait.'],
  ['We prepare the file', 'Documents and follow-up stay in one place. The decision stays with the authority or the employer.'],
];

export default function Home() {
  const [open, setOpen] = useState(0);
  useEffect(() => { document.title = `${COMPANY.name} — Relocation, residence cards and IT roles`; }, []);

  return (
    <div className="clean">
      <section className="yx-hero">
        <div className="yx-hero-copy">
          <p className="eyebrow">For clients from India and Nepal</p>
          <h1>What do you need help with?</h1>
          <p className="lede">Three services. Pick the one that matches where you are. We look at your situation and say what is realistic before any paperwork starts.</p>
          <div className="clean-actions">
            <a className="btn primary lg" href="#choose">Choose a service <Icon name="arrowRight" size={16} /></a>
            <Link className="btn ghost lg" to="/contact">Talk to us</Link>
          </div>
          <ul className="yx-points">
            <li><b>01</b> Relocation</li>
            <li><b>02</b> TRC / PRC</li>
            <li><b>03</b> Vacancies</li>
          </ul>
        </div>
        <div className="yx-hero-photo" style={{ backgroundImage: `url(${photo('pt', 1600)})` }} role="img" aria-label="Lisbon, Portugal" />
      </section>

      <section className="yx-choose" id="choose">
        <div className="container">
          <div className="yx-choose-head">
            <h2>Choose one.</h2>
            <p>Each service is a different situation. Open the one that is yours.</p>
          </div>
          <div className="yx-tiles">
            {SERVICES.map((s, i) => (
              <Link key={s.id} to={s.path} className={`yx-tile ${s.id}`}>
                <img src={photo(s.photo, 900)} alt="" />
                <span className="yx-tile-body">
                  <span className="yx-k">0{i + 1} · {s.place}</span>
                  <h3>{s.title}</h3>
                  <p>{s.who}</p>
                  <span className="yx-go">Open {s.nav} <Icon name="arrowRight" size={15} /></span>
                </span>
              </Link>
            ))}
          </div>
          <p className="yx-unsure">Not sure which one? <Link to="/contact">Tell us where you are and we will say.</Link></p>
        </div>
      </section>

      <section className="yx-steps-sec">
        <div className="container">
          <h2>What happens next.</h2>
          <ol className="yx-steps">
            {STEPS.map(([t, d], i) => (
              <li key={t}>
                <span>0{i + 1}</span>
                <b>{t}</b>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="yx-places">
        <div className="container">
          <div className="yx-choose-head">
            <h2>Where relocation goes.</h2>
            <p>Residence routes across Europe. The full list, with income and documents, is on the relocation page.</p>
          </div>
          <div className="place-row">
            {PLACES.map((c) => (
              <Link key={c} to="/relocation">
                <img src={photo(PHOTOS[c].id, 900)} alt="" />
                <span>{PHOTOS[c].place}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="yx-faq">
        <div className="container yx-faq-grid">
          <div>
            <p className="eyebrow">Before you write</p>
            <h2>A few straight answers.</h2>
            <p className="lede">We work with Indian and Nepali clients, in {COMPANY.languages}.</p>
          </div>
          <div className="faq-plain">
            {FAQ.map(([q, a], i) => (
              <div key={q} className={open === i ? 'on' : ''}>
                <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>{q}<Icon name={open === i ? 'minus' : 'plus'} size={16} /></button>
                {open === i && <p>{a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="yx-close">
        <div className="container">
          <h2>If you are from India or Nepal, start with one message.</h2>
          <p>A case manager replies within one business day.</p>
          <Link className="btn lg yx-close-btn" to="/contact">Contact Ribriz <Icon name="arrowRight" size={16} /></Link>
        </div>
      </section>
    </div>
  );
}
