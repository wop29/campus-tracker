// Extra rows for the Compare table, taken from the researched program catalogue: cost, test policy, LPDP, fit and visa.
// Pure logic. Tested in tests/compare-extra.test.ts.
import { buildCatalogue, nextDeadline, testPolicy, type CatalogueProgram } from './catalogue.ts';
import { costLine, costOf } from './cost.ts';
import { fitFor, type MyGmat } from './fit.ts';
import { visaFor } from './visa.ts';
import type { CompareRow } from './schools.ts';

export type ExtraSchool = { id: string; name: string; short_name: string | null; country: string | null };
const VARIANT = /\b(joint|dual|jd|md|part-time|evening|weekend|online|executive|emba|deferred|scholars|accelerated|january)\b|\//i;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The program to compare for a school: the regular full-time MBA when there is one, else the first program. Null when the school is not in the catalogue. */
export function pickProgram(school: Pick<ExtraSchool, 'name' | 'short_name'>, programs: CatalogueProgram[]): CatalogueProgram | null {
  const names = new Set([norm(school.name), school.short_name ? norm(school.short_name) : ''].filter(Boolean));
  const mine = programs.filter((p) => names.has(norm(p.school)));
  if (mine.length === 0) return null;
  const score = (p: CatalogueProgram) => (p.program.degree_type === 'mba' ? 0 : 2) + (VARIANT.test(p.program.program_name) || (p.program.format != null && p.program.format !== 'full-time') ? 1 : 0);
  return [...mine].sort((a, b) => score(a) - score(b) || a.program.program_name.localeCompare(b.program.program_name))[0];
}

const cell = (text: string | null) => (text ? { text, missing: false, flags: [] as string[] } : { text: 'Not researched', missing: true, flags: [] as string[] });

export function extraRows(schools: ExtraSchool[], catalogueRows: unknown, me: MyGmat | null, home: string, today: Date): CompareRow[] {
  const programs = buildCatalogue(catalogueRows).flatMap((u) => u.programs);
  const picks = schools.map((s) => ({ s, p: pickProgram(s, programs) }));
  if (picks.every((x) => !x.p)) return [];
  const row = (key: string, label: string, f: (s: ExtraSchool, p: CatalogueProgram | null) => string | null): CompareRow =>
    ({ key, label, better: null, cells: picks.map(({ s, p }) => cell(f(s, p))), best: picks.map(() => false) });
  return [
    row('x_program', 'Program compared', (_s, p) => (p ? p.program.program_name : null)),
    row('x_cost', 'Estimated cost (tuition and living)', (_s, p) => (p ? costLine(costOf(p.tuition, p.living, p.program.duration), home) : null)),
    row('x_tests', 'Test policy', (_s, p) => (p ? testPolicy(p.program.tests?.value) : null)),
    row('x_deadline', 'Next application deadline', (_s, p) => { const d = p ? nextDeadline(p.program.deadlines?.value, today) : null; return d?.kind === 'next' ? d.label : d?.kind === 'rolling' ? 'Rolling' : d?.kind === 'passed' ? 'This year\'s deadlines have passed' : null; }),
    row('x_fit', 'Fit for your GMAT', (_s, p) => { const f = p ? fitFor(me, p.program.class_profile) : null; return f ? `${f.text}. ${f.basis}` : null; }),
    row('x_lpdp', 'On the LPDP list', (_s, p) => (p ? (p.lpdpOnList ? 'Yes' : 'Not on the list') : null)),
    row('x_visa', 'Student visa', (s, p) => visaFor(p?.country ?? s.country)?.visa.split('. ')[0] ?? null),
  ];
}
