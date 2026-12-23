#!/usr/bin/env node
// Picks which research records to re-check this week, most urgent first.
//   node scripts/school-data/plan-week.mjs [--budget 60] [--today 2027-01-04] [--json]
// Order: (1) a deadline in the next 45 days and not checked in the last 7 days, (2) low confidence,
// (3) everything else, oldest check first. About 3 page reads per record, so 60 records is about 180 fetches.
import { loadRecords, ISO_DAY } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const budget = Number(opt('--budget', 60));
const today = opt('--today', new Date().toISOString().slice(0, 10));
const days = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);

const recs = loadRecords().map((r) => {
  const next = (r.application?.rounds ?? []).map((x) => x.deadline).filter((d) => d && ISO_DAY.test(d) && d >= today).sort()[0] ?? null;
  const checked = r.status?.last_verified ?? '2026-01-01';
  const age = days(checked, today);
  const soon = next != null && days(today, next) <= 45 && age >= 7;
  const low = r.status?.confidence === 'low';
  const score = (soon ? 1000 - days(today, next) : 0) + (low ? 300 : 0) + Math.min(age, 200);
  const why = [soon && `deadline ${next}`, low && 'low confidence', `last checked ${checked}`].filter(Boolean).join('; ');
  return { r, score, why, next };
}).sort((a, b) => b.score - a.score);

const pick = recs.slice(0, budget);
if (args.includes('--json')) {
  console.log(JSON.stringify(pick.map(({ r, why }) => ({ record_id: r.record_id, file: `data/school-catalogue/${r._file}`, why })), null, 1));
} else {
  console.log(`# School data check, week of ${today}\n\n${pick.length} of ${recs.length} records, most urgent first. For each: open the official pages below, compare the fields, edit the file, set status.last_verified to today.\n`);
  for (const { r, why } of pick) {
    const urls = [...new Set([r.application?.source_url, r.english?.source_url, r.costs?.source_url, r.eligibility_indonesia?.source_url, r.program?.program_url].filter(Boolean))];
    console.log(`- [ ] **${r.school.name}**, ${r.program.name} (\`${r.record_id}\`, ${r._file})\n  Why now: ${why}\n  Check: deadlines and decision dates, English minimums, test policy, essay prompts, application fee, tuition, scholarships\n  Pages: ${urls.join(' , ')}`);
  }
}
