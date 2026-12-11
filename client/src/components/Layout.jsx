import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, homeFor } from '../auth.jsx';
import Icon from './Icon.jsx';
import { COMPANY, SERVICES } from '../content.js';

export const Logo = ({ to = '/' }) => (
  <Link to={to} className="logo" aria-label={`${COMPANY.name} home`}>
    <img className="logo-img logo-light" src="/logo.png" alt="" />
    <img className="logo-img logo-dark" src="/logo-dark.png" alt="" />
  </Link>
);

export function Header() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  const overlay = loc.pathname.startsWith('/programs');
  const bar = useRef(null);
  useEffect(() => { setOpen(false); }, [loc.pathname, loc.search]);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setScrolled(window.scrollY > 24);
        const max = document.documentElement.scrollHeight - innerHeight;
        if (bar.current) bar.current.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
      });
    };
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, [loc.pathname]);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [open]);
  const portal = user ? homeFor(user) : '/login';
  const solid = !overlay || scrolled || open;

  return (
    <>
      <header className={`header ${overlay ? 'overlay' : ''} ${solid ? 'solid' : 'clear'} ${scrolled ? 'compact' : ''}`}>
        <div className="container">
          <Logo />
          <nav className="nav" aria-label="Main">
            {SERVICES.map((s) => <NavLink key={s.id} to={s.path}>{s.nav}</NavLink>)}
            <NavLink to="/contact">Contact</NavLink>
          </nav>
          <div className="actions">
            {user ? (
              <>
                <button className="hlink" onClick={async () => { await logout(); nav('/'); }}>Sign out</button>
                <Link className="btn sm hbtn" to={portal}>{user.role === 'admin' ? 'Admin console' : user.role === 'staff' ? 'My workspace' : 'My portal'} <Icon name="arrowRight" size={14} className="icon-move" /></Link>
              </>
            ) : (
              <>
                <Link className="hlink" to="/login">Sign in</Link>
                <Link className="btn sm hbtn" to="/contact">Talk to us</Link>
              </>
            )}
          </div>
          <button className="burger" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}><span /><span /></button>
        </div>
        <i className="scroll-bar" ref={bar} aria-hidden />
      </header>
      {!overlay && <div className="header-space" />}
      <div className={`mobile-menu ${open ? 'open' : ''}`} aria-hidden={!open}>
        {SERVICES.map((s, i) => <Link key={s.id} to={s.path} style={{ '--i': i }}>{s.nav} <Icon name="arrowRight" size={16} /></Link>)}
        <Link to="/contact" style={{ '--i': 3 }}>Contact <Icon name="arrowRight" size={16} /></Link>
        <div className="stack mt3">
          <Link className="btn primary lg block" to="/contact">Talk to us</Link>
          <Link className="btn ghost lg block" to={portal}>{user ? (user.role === 'staff' ? 'Go to my workspace' : user.role === 'admin' ? 'Admin console' : 'Go to my portal') : 'Sign in'}</Link>
        </div>
      </div>
    </>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Logo />
            <p className="mt2 small" style={{ maxWidth: 320 }}>Relocation, residence cards, and IT vacancies for Indian and Nepali clients.</p>
            <p className="small mt2 mb0"><a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a><span className="muted">{COMPANY.hours}</span></p>
          </div>
          <div>
            <h4>Services</h4>
            {SERVICES.map((s) => <Link key={s.id} to={s.path}>{s.nav}</Link>)}
          </div>
          <div>
            <h4>Company</h4>
            <Link to="/contact">Contact</Link>
            <Link to="/relocation">Relocation routes</Link>
            <Link to="/login">Sign in</Link>
          </div>
        </div>
        <div className="legal">
          <span>© {new Date().getFullYear()} {COMPANY.name}. All rights reserved.</span>
          <span style={{ maxWidth: 640 }}>{COMPANY.name} works with Indian and Nepali clients. We are not a law firm, an employer, or a government body. Visa and residence decisions are made by the authorities.</span>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) { setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 80); return; }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return (<><Header /><main><Outlet /></main><Footer /></>);
}
