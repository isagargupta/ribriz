import { useEffect, useRef, useState } from 'react';

/** Adds `.in` when the element scrolls into view (once). Respects reduced-motion via CSS. */
export function useInView(opts = { threshold: 0.15, rootMargin: '0px 0px -40px 0px' }) {
  const ref = useRef(null);
  const [inView, set] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    if (!('IntersectionObserver' in window)) { set(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { set(true); io.disconnect(); } }, opts);
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView]);
  return [ref, inView];
}

export default function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const [ref, inView] = useInView();
  return (
    <Tag ref={ref} className={`reveal ${inView ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms`, ...rest.style }} {...rest}>
      {children}
    </Tag>
  );
}

/** Counts up to `to` once visible. */
export function CountUp({ to, duration = 1200, prefix = '', suffix = '' }) {
  const [ref, inView] = useInView();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(to); return; }
    let raf; const t0 = performance.now();
    const tick = (t) => { const p = Math.min(1, (t - t0) / duration); setN(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, to, duration]);
  return <span ref={ref}>{prefix}{n.toLocaleString('en')}{suffix}</span>;
}

/** Headline whose words rise in one by one. Words wrapped in *asterisks* are set in italics. */
export function SplitTitle({ text, as: Tag = 'h1', className = '', delay = 0 }) {
  const words = text.split(' ');
  return (
    <Tag className={`split ${className}`} aria-label={text.replace(/\*/g, '')}>
      {words.map((w, i) => {
        const em = /^\*.*\*[.,]?$/.test(w);
        const t = w.replace(/\*/g, '');
        return <span key={i}>{i > 0 && ' '}<span className="w" aria-hidden><span style={{ '--d': i + delay }}>{em ? <em>{t}</em> : t}</span></span></span>;
      })}
    </Tag>
  );
}
