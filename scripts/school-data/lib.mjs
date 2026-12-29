// Shared helpers for the school catalogue pipeline (data/school-catalogue -> public.program_requirements).
// Plain Node, no dependencies. See docs/SCHOOL_DATA.md.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DATA = join(ROOT, 'data', 'school-catalogue');

/** Every research record, with the file it came from. */
export function loadRecords() {
  const out = [];
  const base = join(DATA, 'universities');
  for (const cc of readdirSync(base).sort()) {
    for (const f of readdirSync(join(base, cc)).filter((x) => x.endsWith('.json')).sort()) {
      const file = join('universities', cc, f);
      const doc = JSON.parse(readFileSync(join(DATA, file), 'utf8'));
      for (const r of doc.records) out.push({ ...r, _file: file });
    }
  }
  return out;
}
export const loadReference = () => JSON.parse(readFileSync(join(DATA, 'reference.json'), 'utf8'));

/** MBAs already curated by hand in migrations 019-041 under business-school names. The research copy is kept for weekly checks but not loaded. */
export const CURATED_MBA = new Set([
  'us-harvard-university-grad-business', 'us-massachusetts-institute-of-technology-grad-business', 'us-stanford-university-grad-business',
  'us-yale-university-grad-business', 'us-columbia-university-grad-business', 'us-university-of-pennsylvania-grad-business',
  'us-cornell-university-grad-business', 'us-dartmouth-college-grad-business', 'us-university-of-chicago-grad-business',
  'us-university-of-california-berkeley-grad-business', 'us-new-york-university-grad-business',
]);

// Programs that the hand-curated business-school rows (022_program_data.sql) already list under the
// school's own name (e.g. "MIT Sloan"). Kept here for weekly checks but not loaded, so a student
// does not see the same program twice.
export const CURATED_ALSO = new Set([
  'us-university-of-chicago-grad-business-3',
  'us-massachusetts-institute-of-technology-grad-business-2',
  'us-massachusetts-institute-of-technology-grad-engineering-2',
  'us-university-of-california-berkeley-grad-business-2',
  'us-university-of-michigan-grad-business-3',
  'us-new-york-university-grad-business-2',
  'us-university-of-california-los-angeles-grad-business-2',
  'us-cornell-university-grad-business-2',
  'us-cornell-university-grad-business-3',
  'uk-university-of-cambridge-grad-business-2',
  'uk-university-of-cambridge-grad-policy_education_health-3',
  'uk-university-of-oxford-grad-business-3',
  'sg-national-university-of-singapore-grad-business-2',
  'hk-hong-kong-university-of-science-and-technology-grad-business-2',
  'hk-hong-kong-university-of-science-and-technology-grad-business-3',
]);
export const isCurated = (id) => CURATED_MBA.has(id) || CURATED_ALSO.has(id);

export const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const CYCLE_START = '2026-07-01'; // rounds before this belong to the previous cycle and are not loaded
export const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const s = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
export const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const PARA = /\s*[\[(]\s*paraphras\w*\s*[\])]\s*/gi;
export const isParaphrased = (t) => /paraphras|summar(?:y|ised|ized)\b|not verbatim/i.test(t ?? '');
export const stripMarkers = (t) => (typeof t === 'string' ? t.replace(PARA, ' ').replace(/\s{2,}/g, ' ').trim() : t);

const norm = (t) => t.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z ]/g, ' ').replace(/\b(the|of|at|university)\b/g, ' ').replace(/\s+/g, ' ').trim();
/** LPDP status for one university from reference.json. */
export function lpdpFor(ref, school, country) {
  const lp = ref?.lpdp;
  if (!lp) return null;
  const hit = (lp.universities ?? []).find((u) => u.country === country && (norm(u.name) === norm(school) || norm(u.name).startsWith(norm(school)) || norm(school).startsWith(norm(u.name))));
  const src = lp.source_urls?.[0] ?? null;
  const list_name = "LPDP Universitas Unggulan list (2026)";
  if (!hit) return { on_list: false, list_name, notes: "Not on LPDP's 2026 Universitas Unggulan list. Under the STEM Industri Strategis and SHARE schemes you may still choose it with an Unconditional LoA and proof of the program's quality. Check the latest LPDP guide.", source_url: src };
  if (/All Subject/i.test(hit.notes)) return { on_list: true, list_name, notes: 'On the list for any program (All Subject category).', source_url: src };
  return { on_list: null, list_name, notes: 'On the list for specific STEM programs only. Check that your exact program appears in LPDP\'s STEM list before you apply.', source_url: src };
}
