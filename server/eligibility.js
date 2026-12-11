// Rule-based eligibility scoring for residence programs.
//
// answers = {
//   citizenship: 'eu' | 'non_eu',
//   workType: 'remote_employee' | 'freelancer' | 'business_owner' | 'founder' | 'investor' | 'passive' | 'skilled_offer',
//   monthlyIncome: number (EUR, net),        // work or passive income
//   savings: number (EUR),                   // liquid savings
//   capital: number (EUR),                   // investable capital
//   hasDegree: boolean, yearsExperience: number,
//   dependents: number,
//   countries: string[] (country codes; empty = any),
//   goals: string[] ('pr' | 'low_presence' | 'low_tax' | 'fast')
// }

export function requiredIncome(base, factors, dependents) {
  if (!base) return 0;
  if (!dependents || !factors) return Math.round(base);
  const extra = (factors.first || 0) + Math.max(0, dependents - 1) * (factors.other || 0);
  return Math.round(base * (1 + extra));
}

export function scoreProgram(p, a) {
  const e = p.eligibility || {};
  const reasons = [];
  const gaps = [];
  let score = 0;
  let eligible = true;

  if (p.status === 'closed' || e.closed) {
    return { program: p, score: 0, eligible: false, reasons: [], gaps: ['This program is closed to new applicants.'], requiredIncome: null };
  }

  // Work profile fit
  const types = e.workTypes || [];
  if (types.includes(a.workType)) {
    score += 35;
    reasons.push('Your work profile matches this route.');
  } else {
    eligible = false;
    gaps.push('This route is designed for a different work profile.');
  }

  // Income
  let reqIncome = null;
  if (e.minMonthlyIncome) {
    reqIncome = requiredIncome(e.minMonthlyIncome, e.dependentFactors, a.dependents);
    const inc = Number(a.monthlyIncome) || 0;
    if (inc >= reqIncome) {
      score += 25;
      const margin = inc / reqIncome;
      if (margin >= 1.3) { score += 5; reasons.push(`Income comfortably above the €${reqIncome.toLocaleString('en')}/mo requirement.`); }
      else reasons.push(`Income meets the €${reqIncome.toLocaleString('en')}/mo requirement${a.dependents ? ' (incl. dependents)' : ''}.`);
    } else {
      eligible = false;
      const short = reqIncome - inc;
      gaps.push(`Income is €${short.toLocaleString('en')}/mo short of the ~€${reqIncome.toLocaleString('en')}/mo requirement${a.dependents ? ' for your family size' : ''}.`);
      if (inc >= reqIncome * 0.85) score += 8; // close — savings can sometimes bridge
    }
  }

  // Capital (investor routes)
  if (e.minCapital) {
    const cap = Number(a.capital) || 0;
    if (cap >= e.minCapital) { score += 30; reasons.push(`Investable capital meets the €${e.minCapital.toLocaleString('en')}+ entry point.`); }
    else { eligible = false; gaps.push(`Requires at least €${e.minCapital.toLocaleString('en')} of investable capital.`); }
  }

  // Savings
  if (e.minSavings) {
    const sv = (Number(a.savings) || 0) + (Number(a.capital) || 0);
    if (sv >= e.minSavings) { score += 15; reasons.push('Savings cover the proof-of-funds requirement.'); }
    else { score -= 5; gaps.push(`Plan for proof of funds of roughly €${e.minSavings.toLocaleString('en')}+.`); }
  }

  // Qualifications
  if (e.degreeOrYears) {
    if (a.hasDegree || (Number(a.yearsExperience) || 0) >= e.degreeOrYears) { score += 10; reasons.push('Qualifications requirement satisfied.'); }
    else { eligible = false; gaps.push(`Needs a university degree or ~${e.degreeOrYears} years of professional experience.`); }
  }

  // Family
  if (a.dependents > 0 && !p.family_allowed) { score -= 15; gaps.push('Family members cannot be included on this route.'); }

  // Goals
  const goals = a.goals || [];
  if (goals.includes('pr')) {
    if (e.prPath) { score += 10; reasons.push('Leads towards permanent residence.'); }
    else { score -= 10; gaps.push('Does not lead to permanent residence.'); }
  }
  if (goals.includes('low_presence') && e.lowPresence) { score += 10; reasons.push('Minimal physical-presence requirement.'); }
  if (goals.includes('low_tax') && /tax|Beckham|exempt|relief|IFICI/i.test(p.tax_note || '')) { score += 6; reasons.push('Has a favourable tax regime worth exploring.'); }
  if (goals.includes('fast') && /days|20 working/i.test(p.processing_time || '') && !/month/i.test((p.processing_time || '').split('·')[0])) { score += 4; }

  // Country preference
  if (a.countries?.length) {
    if (a.countries.includes(p.country_code)) { score += 12; reasons.push(`${p.country} is one of your preferred countries.`); }
    else score -= 8;
  }

  if (e.prPath && !goals.includes('pr')) score += 4; // long-term value even when not asked for
  if (p.featured) score += 2;
  score = Math.max(0, Math.min(100, score));
  return { program: p, score, eligible, reasons, gaps, requiredIncome: reqIncome };
}

export function assess(programs, answers) {
  const a = { dependents: 0, goals: [], countries: [], ...answers };
  a.dependents = Math.max(0, Math.min(10, Number(a.dependents) || 0));
  const results = programs.map((p) => scoreProgram(p, a)).filter((r) => r.score > 0 || r.eligible);
  results.sort((x, y) => Number(y.eligible) - Number(x.eligible) || y.score - x.score);
  return {
    euCitizen: a.citizenship === 'eu',
    eligible: results.filter((r) => r.eligible).slice(0, 8),
    nearMisses: results.filter((r) => !r.eligible && r.score >= 30).slice(0, 4),
  };
}
