// Cost of a program in the school's currency and in the student's own. Pure logic. Tested in tests/cost.test.ts.
// Exchange rates are rough fixed estimates (units of USD per 1 unit of currency) and are always shown as "about".

export const RATES_TO_USD: Record<string, number> = {
  USD: 1, EUR: 1.08, GBP: 1.27, AUD: 0.65, NZD: 0.6, CAD: 0.73, SGD: 0.75, HKD: 0.128, CHF: 1.12, CNY: 0.138, JPY: 0.0066,
  KRW: 0.00072, INR: 0.012, MYR: 0.22, THB: 0.028, AED: 0.272, SEK: 0.095, DKK: 0.145, NOK: 0.093, IDR: 0.000061,
};
export const COST_CURRENCIES = ['IDR', 'USD', 'SGD', 'EUR', 'GBP', 'AUD'] as const;

export type Amount = { amount: number; currency: string; basis?: string | null };
export type CostBreakdown = { currency: string; tuitionYear: number | null; livingYear: number | null; yearly: number | null; years: number; total: number | null; partial: boolean };

/** Years from "2 years", "21 months", "12 months", "3-4 years" (the shorter one) or "1.5 years". Null when unclear. */
export function yearsFrom(duration: string | null | undefined): number | null {
  if (!duration) return null;
  const t = duration.toLowerCase();
  const range = t.match(/(\d+(?:\.\d+)?)\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(year|month)/);
  const single = t.match(/(\d+(?:\.\d+)?)\s*(year|yr|month)/);
  const m = range ? { n: Number(range[1]), unit: range[3] } : single ? { n: Number(single[1]), unit: single[2] } : null;
  if (!m || !(m.n > 0)) return null;
  const y = m.unit.startsWith('month') ? m.n / 12 : m.n;
  return y > 0 && y <= 8 ? Math.round(y * 4) / 4 : null;
}

const isTotal = (a: Amount | null) => !!a && /total|program|course|whole/i.test(a.basis ?? '');

/** Tuition plus living costs for one year and for the whole program. Uses 1 year when the length is unknown, and says so via `partial`. */
export function costOf(tuition: Amount | null, living: Amount | null, duration: string | null | undefined): CostBreakdown | null {
  if (!tuition && !living) return null;
  const currency = (tuition ?? living)!.currency;
  if (tuition && living && tuition.currency !== living.currency) return null; // never mix currencies silently
  const years = yearsFrom(duration);
  const y = years ?? 1;
  const tuitionTotal = tuition ? (isTotal(tuition) ? tuition.amount : tuition.amount * y) : null;
  const livingTotal = living ? (isTotal(living) ? living.amount : living.amount * y) : null;
  const total = tuitionTotal == null && livingTotal == null ? null : (tuitionTotal ?? 0) + (livingTotal ?? 0);
  const perYear = (a: Amount | null, tot: number | null) => (a == null || tot == null ? null : isTotal(a) ? Math.round(tot / y) : a.amount);
  const tuitionYear = perYear(tuition, tuitionTotal), livingYear = perYear(living, livingTotal);
  const yearly = tuitionYear == null && livingYear == null ? null : (tuitionYear ?? 0) + (livingYear ?? 0);
  return { currency, tuitionYear, livingYear, yearly, years: y, total, partial: !tuition || !living || years == null };
}

export function convert(amount: number, from: string, to: string): number | null {
  const a = RATES_TO_USD[from.toUpperCase()], b = RATES_TO_USD[to.toUpperCase()];
  if (!a || !b) return null;
  return (amount * a) / b;
}

/** "USD 133,655", "Rp 2.1 billion", "Rp 850 million", "SGD 120,000". */
export function formatMoney(amount: number, currency: string): string {
  const c = currency.toUpperCase();
  if (c === 'IDR') {
    if (amount >= 1e9) return `Rp ${(amount / 1e9).toFixed(amount >= 1e10 ? 1 : 2).replace(/\.?0+$/, '')} billion`;
    if (amount >= 1e6) return `Rp ${Math.round(amount / 1e6).toLocaleString('en-US')} million`;
    return `Rp ${Math.round(amount).toLocaleString('en-US')}`;
  }
  return `${c} ${Math.round(amount).toLocaleString('en-US')}`;
}

/** One line for a program card: "About USD 133,655 a year, USD 267,310 over 2 years (about Rp 4.2 billion)". Null when there is no cost data. */
export function costLine(c: CostBreakdown | null, homeCurrency: string): string | null {
  if (!c || c.yearly == null || c.total == null) return null;
  const own = `${formatMoney(c.yearly, c.currency)} a year`;
  const whole = c.years > 1 || c.years < 1 ? `, ${formatMoney(c.total, c.currency)} over ${c.years === 1.5 ? '1.5' : c.years} ${c.years === 1 ? 'year' : 'years'}` : '';
  const home = c.currency.toUpperCase() !== homeCurrency.toUpperCase() ? convert(c.total, c.currency, homeCurrency) : null;
  const inHome = home != null ? ` (about ${formatMoney(home, homeCurrency)} in total)` : '';
  return `About ${own}${whole}${inHome}${c.partial ? '. Part of the cost is missing or the length is unclear' : ''}`;
}
