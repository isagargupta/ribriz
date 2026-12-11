// Simplified national flags as inline SVG (consistent on every OS, unlike emoji flags).
const H = (colors) => colors.map((c, i) => <rect key={i} x="0" y={(20 / colors.length) * i} width="30" height={20 / colors.length + 0.05} fill={c} />);
const V = (colors) => colors.map((c, i) => <rect key={i} x={(30 / colors.length) * i} y="0" width={30 / colors.length + 0.05} height="20" fill={c} />);

const FLAGS = {
  PT: <><rect width="30" height="20" fill="#DA291C" /><rect width="12" height="20" fill="#046A38" /><circle cx="12" cy="10" r="4" fill="#FFE900" /><circle cx="12" cy="10" r="2.4" fill="#DA291C" /></>,
  ES: <><rect width="30" height="20" fill="#AA151B" /><rect y="5" width="30" height="10" fill="#F1BF00" /></>,
  IT: V(['#009246', '#fff', '#CE2B37']),
  FR: V(['#0055A4', '#fff', '#EF4135']),
  DE: H(['#000', '#DD0000', '#FFCE00']),
  HU: H(['#CE2939', '#fff', '#477050']),
  EE: H(['#0072CE', '#000', '#fff']),
  LT: H(['#FDB913', '#006A44', '#C1272D']),
  LV: <><rect width="30" height="20" fill="#9E3039" /><rect y="8" width="30" height="4" fill="#fff" /></>,
  MT: <><rect width="30" height="20" fill="#CF142B" /><rect width="15" height="20" fill="#fff" /><rect x="2.5" y="2.5" width="3" height="3" fill="#999" /></>,
  HR: <>{H(['#FF0000', '#fff', '#171796'])}<rect x="12" y="5.5" width="6" height="7" fill="#fff" stroke="#FF0000" strokeWidth=".6" /><path d="M12 5.5h2v1.75h-2zM16 5.5h2v1.75h-2zM14 7.25h2V9h-2zM12 9h2v1.75h-2zM16 9h2v1.75h-2zM14 10.75h2v1.75h-2z" fill="#FF0000" /></>,
  GR: <>{[...Array(9)].map((_, i) => <rect key={i} y={(20 / 9) * i} width="30" height={20 / 9 + 0.05} fill={i % 2 ? '#fff' : '#0D5EAF'} />)}<rect width="11.1" height="11.1" fill="#0D5EAF" /><rect x="4.45" width="2.2" height="11.1" fill="#fff" /><rect y="4.45" width="11.1" height="2.2" fill="#fff" /></>,
};

export default function Flag({ code, size = 22, className = '', title }) {
  const h = Math.round(size * (2 / 3));
  const f = FLAGS[code];
  return (
    <span className={`flag-svg ${className}`} style={{ width: size, height: h }} title={title || code}>
      {f ? <svg viewBox="0 0 30 20" width={size} height={h} aria-hidden>{f}</svg> : <span className="flag-fallback">{code}</span>}
    </span>
  );
}

export const COUNTRIES = [
  ['PT', 'Portugal'], ['ES', 'Spain'], ['IT', 'Italy'], ['GR', 'Greece'], ['HR', 'Croatia'], ['EE', 'Estonia'],
  ['MT', 'Malta'], ['HU', 'Hungary'], ['DE', 'Germany'], ['FR', 'France'], ['LT', 'Lithuania'], ['LV', 'Latvia'],
];
