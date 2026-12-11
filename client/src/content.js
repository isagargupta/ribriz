// Editable marketing content. Change these to match your business.
export const COMPANY = {
  name: 'Ribriz',
  email: 'hello@ribriz.com',
  phone: '+351 000 000 000',
  hours: 'Mon–Fri, 9:00–18:00 CET',
  languages: 'English, Hindi & Nepali',
  clients: 'Indian and Nepali clients',
};

export const SERVICES = [
  {
    id: 'relocation',
    path: '/relocation',
    nav: 'Relocation',
    title: 'Relocation',
    summary: 'Move to Europe on a visa that fits how you earn. Digital nomad, startup, investor, passive income, freelancer and skilled routes.',
    who: 'You are in India or Nepal and want to move.',
    photo: 'pt',
    place: 'Lisbon, Portugal',
  },
  {
    id: 'trc',
    path: '/residence',
    nav: 'TRC / PRC',
    title: 'TRC / PRC',
    summary: 'Already in Europe and need a temporary or permanent residence card. We read your situation and prepare the right file.',
    who: 'You are already in Europe and need a card.',
    photo: 'fr',
    place: 'Paris, France',
  },
  {
    id: 'vacancies',
    path: '/vacancies',
    nav: 'Vacancies',
    title: 'Vacancies & internships',
    summary: 'IT roles and related corporate jobs — full-time vacancies and internships — for candidates from India and Nepal.',
    who: 'You want an IT or corporate role.',
    photo: 'de-frankfurt',
    place: 'Frankfurt, Germany',
  },
];

// IMPORTANT: replace with real client reviews (with their permission) before launch.
// Entries marked `placeholder: true` are shown in development only and hidden in production builds,
// so the live site never displays reviews that didn't happen.
export const TESTIMONIALS = [
  { placeholder: true, name: 'Client name', meta: 'Software engineer · Portugal D8', initials: 'CN', quote: 'Replace this with a real review. Describe the outcome the client got and what made the process easy — e.g. knowing exactly which document was missing.' },
  { placeholder: true, name: 'Client name', meta: 'Founder · Estonia Startup Visa', initials: 'CN', quote: 'Replace this with a real review. Specific details (timeline, a problem you solved) make reviews far more convincing than general praise.' },
  { placeholder: true, name: 'Client name', meta: 'Retired couple · Spain Non-Lucrative', initials: 'CN', quote: 'Replace this with a real review. Ask happy clients for one or two sentences when their visa is approved.' },
];

export const FAQ = [
  ['Who do you work with?', 'Indian and Nepali clients only. If you hold another passport, we are not the right firm for this.'],
  ['What are the three services?', 'Relocation (a visa to move to Europe), TRC/PRC (a residence card when you are already in Europe), and vacancies or internships in IT and related companies.'],
  ['Do you guarantee a visa, a card, or a job?', 'No. Consulates, immigration offices and employers make those decisions. We examine your situation, tell you what is realistic, and prepare a complete file.'],
  ['What is the difference between TRC and PRC?', 'A TRC is a temporary residence card for a fixed stay. A PRC is a permanent or long-term card, usually after you have already lived in the country legally. Which one applies depends on your current status — that is what we check first.'],
];

export const ROUTES = [
  { id: 'digital_nomad', persona: 'I work remotely', title: 'Digital nomad visas', blurb: 'For employees and freelancers earning from companies or clients outside the country.', photo: 'work', place: 'Remote work', programs: ['portugal-d8-digital-nomad', 'spain-digital-nomad', 'italy-digital-nomad'] },
  { id: 'startup', persona: 'I’m building a startup', title: 'Startup & founder visas', blurb: 'For founders of innovative, scalable companies — often with a vetted business plan.', photo: 'ee', place: 'Tallinn', programs: ['estonia-startup-visa', 'spain-entrepreneur', 'lithuania-startup-visa'] },
  { id: 'golden', persona: 'I want to invest', title: 'Investor residence', blurb: 'Residence through qualifying investment in funds, companies or property — often with minimal stay.', photo: 'gr', place: 'Athens', programs: ['portugal-golden-visa', 'greece-golden-visa', 'italy-investor-visa'] },
  { id: 'passive', persona: 'I’m retired / have passive income', title: 'Passive income visas', blurb: 'For pensions, rentals, dividends or savings — no local job needed.', photo: 'pt-algarve', place: 'Algarve', programs: ['portugal-d7-passive-income', 'spain-non-lucrative', 'italy-elective-residence'] },
  { id: 'freelancer', persona: 'I’m self-employed', title: 'Freelancer permits', blurb: 'Base your independent business locally and work with local clients.', photo: 'de', place: 'Berlin', programs: ['germany-freelance', 'spain-self-employment', 'france-talent-passport'] },
  { id: 'talent', persona: 'I have a job offer', title: 'Talent & skilled permits', blurb: 'For skilled professionals hired by a European employer, or exceptional talent.', photo: 'de-frankfurt', place: 'Frankfurt', programs: ['germany-eu-blue-card', 'spain-highly-qualified', 'france-talent-passport'] },
];

// Photography: Unsplash License (free for commercial use, no attribution required).
// Self-hosted in client/public/img as <name>.jpg (2000px) and <name>-sm.jpg (900px).
// To replace a photo, overwrite both files with the same names.
export const PHOTOS = {
  PT: { id: 'pt', place: 'Lisbon, Portugal' },
  ES: { id: 'es', place: 'Seville, Spain' },
  IT: { id: 'it', place: 'Rome, Italy' },
  GR: { id: 'gr', place: 'Athens, Greece' },
  HR: { id: 'hr', place: 'Dubrovnik, Croatia' },
  EE: { id: 'ee', place: 'Tallinn, Estonia' },
  MT: { id: 'mt', place: 'Valletta, Malta' },
  DE: { id: 'de', place: 'Berlin, Germany' },
  FR: { id: 'fr', place: 'Paris, France' },
  HU: { id: 'hu', place: 'Budapest, Hungary' },
  LT: { id: 'lt', place: 'Vilnius, Lithuania' },
  LV: { id: 'lv', place: 'Riga, Latvia' },
  work: { id: 'work', place: '' },
};
export const photo = (id, w = 1600) => `/img/${id}${w <= 900 ? '-sm' : ''}.jpg`;
// Programmes that get their own photo; the rest use their country's photo.
export const PROGRAM_PHOTOS = {
  'portugal-golden-visa': { id: 'pt-porto', place: 'Porto, Portugal' },
  'portugal-d7-passive-income': { id: 'pt-algarve', place: 'Algarve, Portugal' },
  'spain-entrepreneur': { id: 'es-madrid', place: 'Madrid, Spain' },
  'spain-highly-qualified': { id: 'es-bcn', place: 'Barcelona, Spain' },
  'spain-self-employment': { id: 'es-valencia', place: 'Valencia, Spain' },
  'spain-non-lucrative': { id: 'es-malaga', place: 'Málaga, Spain' },
  'spain-golden-visa': { id: 'es-mallorca', place: 'Palma, Mallorca' },
  'italy-elective-residence': { id: 'it-florence', place: 'Florence, Italy' },
  'italy-investor-visa': { id: 'it-milan', place: 'Milan, Italy' },
  'estonia-digital-nomad': { id: 'ee-old', place: 'Tallinn Old Town, Estonia' },
  'greece-digital-nomad': { id: 'gr-island', place: 'Santorini, Greece' },
  'germany-eu-blue-card': { id: 'de-frankfurt', place: 'Frankfurt, Germany' },
  'malta-permanent-residence': { id: 'mt-coast', place: 'Valletta harbour, Malta' },
};
/** Photo and caption for a programme: its own photo if it has one, else its country's. */
export const programPhoto = (p, w) => photo((PROGRAM_PHOTOS[p.slug] || PHOTOS[p.country_code] || PHOTOS.work).id, w);
export const programPlace = (p) => (PROGRAM_PHOTOS[p.slug] || PHOTOS[p.country_code])?.place || p.country;
/** Photo for a country code, falling back to the general work photo. */
export const countryPhoto = (code, w) => photo((PHOTOS[code] || PHOTOS.work).id, w);
// Hero slideshow: country, the programme to feature in the caption
export const HERO_SLIDES = [
  ['PT', 'portugal-d8-digital-nomad'],
  ['HR', 'croatia-digital-nomad'],
  ['IT', 'italy-digital-nomad'],
  ['GR', 'greece-golden-visa'],
];
