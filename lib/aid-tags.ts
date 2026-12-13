/**
 * Turns the free text of a scholarship (amount, who can get it) into short, labelled bullets and filter tags:
 * who gives it, what it covers, and who can get it (citizenship, background, field, how it is chosen).
 * Rules only, from the published wording. When the wording says nothing, we say "not published" instead of guessing.
 */
import type { AidEntry } from './aid.ts';

export type Provider = 'id-gov' | 'gov' | 'university' | 'sponsor';
export const PROVIDER_LABEL: Record<Provider, string> = {
  'id-gov': 'Indonesian government', gov: 'Other governments and international bodies', university: 'The university', sponsor: 'Foundations and companies',
};

export type Coverage = 'full-tuition' | 'part-tuition' | 'set-amount' | 'living' | 'travel' | 'app-fee' | 'unknown';
export const COVERAGE_LABEL: Record<Coverage, string> = {
  'full-tuition': 'Full tuition', 'part-tuition': 'Part of tuition', 'set-amount': 'A set amount', living: 'Living costs or allowance',
  travel: 'Flights or travel', 'app-fee': 'Application fee', unknown: 'Amount not published',
};

const low = (s: string | null | undefined) => (s ?? '').toLowerCase();

/** Who gives the money. Fee waivers are given by the school. */
export function providerOf(e: AidEntry): Provider {
  const n = low(e.name);
  if (e.kind === 'government' || /\blpdp\b|indonesia/.test(n)) return 'id-gov';
  if (/eiffel|\badb\b|asian development bank|apec|chevening|fulbright|australia awards|erasmus/.test(n)) return 'gov';
  if (/foundation|fundaci|laidlaw|skoll|sanofi|hilti|nestl|fort[eé]|cma cgm|hinrich|pershing|kuo /.test(n)) return 'sponsor';
  return 'university';
}

/** What a scholarship pays for, each with a short line in the student's terms. */
export function coverageOf(e: AidEntry): { tag: Coverage; text: string }[] {
  if (e.kind === 'fee_waiver') {
    const t = low(e.eligibility);
    return [{ tag: 'app-fee', text: /rebate upon enrol|refund(ed)? (upon|when you) enrol/.test(t) ? 'Application fee refunded when you enrol' : /reduced/.test(t) ? 'Application fee waived or reduced' : 'Application fee waived' }];
  }
  if (e.key === 'gov:lpdp') return [
    { tag: 'full-tuition', text: 'Full tuition' }, { tag: 'living', text: 'Monthly living allowance' },
    { tag: 'travel', text: 'Flights, visa and insurance, as set in the LPDP guidebook' },
  ];
  const a = low(e.amount); const out: { tag: Coverage; text: string }[] = [];
  const pct = a.match(/(up to |about |typically )?(\d{1,3})(?:-(\d{1,3}))?% of tuition/);
  const upTo = (e.amount ?? '').match(/^\s*(\$[\d,]+|[A-Z]{3}\s?[\d,]+) to full tuition/i);
  if (upTo) out.push({ tag: 'part-tuition', text: `From ${upTo[1]} up to full tuition` });
  else if (/full (mba )?(tuition|fees)|100% of tuition/.test(a)) out.push({ tag: 'full-tuition', text: 'Full tuition' });
  else if (pct) out.push({ tag: 'part-tuition', text: `${pct[1] ? pct[1][0].toUpperCase() + pct[1].slice(1) : ''}${pct[2]}${pct[3] ? ` to ${pct[3]}` : ''}% of tuition` });
  else if (/portion of tuition|off tuition|deducted from tuition|tuition\/fees only|partial|to full tuition/.test(a)) out.push({ tag: 'part-tuition', text: /to full tuition/.test(a) ? 'From part of tuition up to full tuition' : 'Part of tuition' });
  const money = (e.amount ?? '').match(/((?:up to |average (?:about )?|typically up to )?(?:USD|US\$|\$|EUR|GBP|CHF|S\$|HK\$|SGD|HKD)\s?[\d,.]+(?:\s?(?:-|to)\s?[\d,.]+)?(?:,000)?)/i);
  if (money && !upTo && !out.some((o) => o.tag === 'full-tuition')) out.push({ tag: 'set-amount', text: money[1].replace(/^./, (c) => c.toUpperCase()) });
  if (/living|stipend|allowance|monthly/.test(a)) out.push({ tag: 'living', text: /monthly/.test(a) ? 'Monthly allowance' : 'Living costs' });
  if (/flight|travel|air ?fare/.test(a)) out.push({ tag: 'travel', text: 'Flights or travel' });
  if (!out.length) out.push({ tag: 'unknown', text: /var(y|ies)|competitive|case by case/.test(a) ? 'Amount varies, not published' : 'Amount not published' });
  return out;
}

export type Who = { label: 'Citizenship' | 'Who' | 'Field or background' | 'How it is chosen'; text: string };

/** Who can get it, as labelled bullets. Nothing is invented: each bullet comes from words in the published rules. */
export function eligibilityOf(e: AidEntry): Who[] {
  const t = low(e.eligibility); const n = low(e.name); const both = `${n} ${t}`;
  const out: Who[] = [];
  // Citizenship
  if (e.key === 'gov:lpdp' || /indonesian citizens/.test(t)) out.push({ label: 'Citizenship', text: 'Indonesian citizens' });
  else if (/asean/.test(both)) out.push({ label: 'Citizenship', text: 'Citizens of ASEAN countries' });
  else if (/apec/.test(both)) out.push({ label: 'Citizenship', text: 'Citizens of APEC economies (not Singaporeans)' });
  else if (/asian development bank|\badb\b/.test(both)) out.push({ label: 'Citizenship', text: 'Citizens of Asian Development Bank member countries' });
  else if (/least-developed|developing countr|low and middle income|overseas development aid|emerging markets/.test(t)) out.push({ label: 'Citizenship', text: 'From developing or emerging countries' });
  else if (/african/.test(t)) out.push({ label: 'Citizenship', text: 'Citizens of African countries' });
  else if (/spanish nationals/.test(t)) out.push({ label: 'Citizenship', text: 'Spanish nationals only' });
  else if (/non-french/.test(t)) out.push({ label: 'Citizenship', text: 'Non-French students' });
  else if (/international|all citizenships|all nationalities|no nationality limits|domestic (and|or) international|incl\. international/.test(t) || e.internationalOk) out.push({ label: 'Citizenship', text: 'Open to international students' });
  // Who
  if (/\bwomen\b/.test(both)) out.push({ label: 'Who', text: 'Women' });
  if (/military|veteran|active[- ]duty/.test(t)) out.push({ label: 'Who', text: 'Military or veterans' });
  if (/peace corps|americorps|teach for/.test(t)) out.push({ label: 'Who', text: 'Peace Corps, AmeriCorps or Teach For programs' });
  if (/government\/nonprofit|government employees|nonprofit/.test(t)) out.push({ label: 'Who', text: 'Government or nonprofit employees' });
  if (/first-generation/.test(t)) out.push({ label: 'Who', text: 'First-generation college graduates' });
  if (/alumni|current [a-z ]*students|returning [a-z ]*graduates|degree holders|full-time students|undergrads/.test(t.replace(/teach for (america|india|all) alumni|peace corps[a-z /]*alumni/g, ''))) out.push({ label: 'Who', text: 'Certain alumni or current students (see the official page)' });
  const age = t.match(/under (\d{2})/); if (age) out.push({ label: 'Who', text: `Under ${age[1]}` });
  if (/campus visit|open house|symposium/.test(t)) out.push({ label: 'Who', text: 'Attended a campus visit or school event' });
  if (/reapplicant/.test(t)) out.push({ label: 'Who', text: 'Reapplicants' });
  // Field or background
  const fields: [RegExp, string][] = [[/engineering/, 'Engineering degree'], [/\bstem\b/, 'STEM background'], [/healthcare|life sciences/, 'Healthcare or life sciences'],
    [/social sector|social impact|social entrepreneur/, 'Social sector or social impact'], [/sustainab/, 'Sustainability'], [/global trade/, 'Global trade careers'],
    [/entrepreneur/, 'Entrepreneurs'], [/rural|underserved/, 'Rural or underserved communities']];
  for (const [re, label] of fields) if (re.test(both) && !out.some((o) => o.text === label)) out.push({ label: 'Field or background', text: label });
  if (/mfe-specific|msqf|master in finance|mfin/.test(both)) out.push({ label: 'Field or background', text: 'Only for the finance master’s program' });
  // How it is chosen
  if (/automatic|no separate application|no application required|considered automatically|auto-considered/.test(t)) out.push({ label: 'How it is chosen', text: e.kind === 'fee_waiver' ? 'Automatic for some groups; others must apply using a form' : 'Automatic: every admitted student is considered' });
  if (/need|financial means|financial constraints|hardship|afford/.test(t)) out.push({ label: 'How it is chosen', text: 'Based on financial need' });
  if (/merit|excellence|achievement|leadership|outstanding/.test(both) && e.kind !== 'fee_waiver') out.push({ label: 'How it is chosen', text: 'Based on merit and leadership' });
  if (/essay|separate form|optional form|indicate interest|apply to both|complete the|request/.test(t)) out.push({ label: 'How it is chosen', text: 'Needs its own form, essay or request' });
  if (/by invitation/.test(t)) out.push({ label: 'How it is chosen', text: 'By invitation' });
  return out.length ? out : [{ label: 'Who', text: 'Not stated on the official page' }];
}

/** The type line for a card: "Application fee waiver" says more than "Fee waiver". */
export function kindLabel(e: AidEntry): string {
  if (e.kind === 'fee_waiver') return /rebate upon enrol|refund(ed)? (upon|when you) enrol/.test(low(e.eligibility)) ? 'Application fee refund' : 'Application fee waiver';
  return 'Scholarship';
}
