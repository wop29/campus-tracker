#!/usr/bin/env node
// Builds the researched catalogue into a Supabase migration.
//   node scripts/school-data/build.mjs --check            validate only, print a report
//   node scripts/school-data/build.mjs --out 042_x.sql    validate, then write supabase/migrations/042_x.sql
// The migration upserts on (school_name, program_name), so running a newer one simply refreshes the rows.
// Research fields stay in the files under data/school-catalogue; this turns them into the shape lib/programs.ts reads.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT, loadRecords, loadReference, CURATED_MBA, isCurated, ISO_DAY, CYCLE_START, isObj, s, n, isParaphrased, stripMarkers, lpdpFor } from './lib.mjs';

const args = process.argv.slice(2);
const outName = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
// --since <git ref>: only records added or changed since that commit (weekly updates), plus deletes for removed ones.
const since = args.includes('--since') ? args[args.indexOf('--since') + 1] : null;
const today = new Date().toISOString().slice(0, 10);

const DEGREE = { bachelor: 'undergrad', mba: 'mba', master: 'masters' };
const fmtDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const join2 = (...parts) => parts.filter(Boolean).join(' ').replace(/\s{2,}/g, ' ').trim() || null;
const sourced = (value, url) => (value ? { value, source_url: s(url) } : null);

/* ------------------------------------------------------------------ checks */
const problems = []; // { level: 'error'|'warn', id, msg }
const err = (id, msg) => problems.push({ level: 'error', id, msg });
const warn = (id, msg) => problems.push({ level: 'warn', id, msg });

function check(r) {
  const id = r.record_id ?? '(no id)';
  if (!r.record_id) err(id, 'missing record_id');
  if (!r.school?.name || !r.program?.name) err(id, 'missing school or program name');
  if (!DEGREE[r.program?.degree_type]) err(id, `unknown degree_type ${r.program?.degree_type}`);
  for (const rd of r.application?.rounds ?? []) {
    if (rd.deadline && !ISO_DAY.test(rd.deadline)) err(id, `bad deadline ${rd.deadline}`);
    if (rd.deadline && rd.deadline < CYCLE_START) warn(id, `round "${rd.name}" deadline ${rd.deadline} is from the previous cycle; not loaded`);
    if (rd.deadline && rd.deadline > '2028-06-30') warn(id, `round "${rd.name}" deadline ${rd.deadline} looks too far ahead`);
  }
  const e = r.english ?? {};
  if (n(e.ielts_overall) != null && (e.ielts_overall < 4 || e.ielts_overall > 9)) err(id, `IELTS ${e.ielts_overall} out of range`);
  if (n(e.toefl_ibt) != null && !((e.toefl_ibt >= 1 && e.toefl_ibt <= 6) || (e.toefl_ibt >= 40 && e.toefl_ibt <= 120))) err(id, `TOEFL ${e.toefl_ibt} out of range`);
  if (n(e.duolingo) != null && (e.duolingo < 80 || e.duolingo > 160)) err(id, `Duolingo ${e.duolingo} out of range`);
  const c = r.costs ?? {};
  if (n(c.tuition_per_year) != null && !s(c.tuition_currency)) err(id, 'tuition without currency');
  if (n(c.tuition_per_year) != null && c.tuition_per_year <= 0) err(id, 'tuition is zero or negative');
  for (const [k, v] of Object.entries(r)) {
    if (isObj(v) && 'source_url' in v && v.source_url && !/^https:\/\//.test(v.source_url)) warn(id, `${k}.source_url is not https`);
  }
  if (r.status?.confidence === 'low') warn(id, 'low confidence: check by hand before students rely on it');
}

/* ------------------------------------------------------------------ transform */
function englishOf(e) {
  if (!isObj(e)) return null;
  const ielts = n(e.ielts_overall) != null ? `${e.ielts_overall} overall${n(e.ielts_min_band) != null ? `, ${e.ielts_min_band} each band` : ''}` : null;
  let toefl = null;
  if (n(e.toefl_ibt) != null) toefl = e.toefl_ibt > 6 ? `${e.toefl_ibt} iBT` : `${e.toefl_ibt} (new 1-6 scale)`;
  if (s(e.toefl_note)) toefl = join2(toefl ? `${toefl}.` : null, e.toefl_note);
  const out = {
    ielts_min: ielts, toefl_min: toefl,
    duolingo: n(e.duolingo) != null ? String(e.duolingo) : null, pte_min: n(e.pte) != null ? String(e.pte) : null,
    other_tests: s(e.other), waiver: s(e.waiver_note), source_url: s(e.source_url),
  };
  return Object.values(out).some((v) => v) ? out : null;
}
const TEST_WORD = { required: 'required', optional: 'optional', waivable: 'required, waivers available', not_required: 'not required', not_considered: 'not considered', not_applicable: null };
function testsOf(r) {
  const t = r.tests ?? {};
  const ug = r.level === 'undergraduate';
  const policy = ug ? t.sat_act : t.gmat_gre;
  const head = policy && TEST_WORD[policy] ? `${ug ? 'SAT/ACT' : 'GMAT/GRE'}: ${TEST_WORD[policy]}.` : null;
  return sourced(join2(head, s(t.note)), t.source_url);
}
function essaysOf(r) {
  const e = r.essays ?? {};
  const items = (e.items ?? []).filter((i) => s(i?.prompt)).map((i) => ({
    prompt: stripMarkers(i.prompt), limit: n(i.word_limit) != null ? `${i.word_limit} words` : null, required: i.required !== false,
    official: !isParaphrased(i.prompt) && !isParaphrased(e.note),
  }));
  if (s(e.personal_statement)) items.unshift({ prompt: stripMarkers(e.personal_statement), limit: null, required: true, official: false });
  return items.length ? { items, source_url: s(e.source_url) } : null;
}
function roundsOf(r) {
  const a = r.application ?? {};
  const rounds = (a.rounds ?? []).filter((x) => !x.deadline || x.deadline >= CYCLE_START);
  return rounds;
}
function deadlinesText(r) {
  const a = r.application ?? {};
  const parts = roundsOf(r).map((x) => {
    const when = x.deadline ? fmtDay(x.deadline) : 'date not published';
    const time = x.deadline && s(x.deadline_time) ? ` ${x.deadline_time}${s(x.timezone) ? ` (${x.timezone})` : ''}` : '';
    const dec = x.decision_date ? `; decision ${fmtDay(x.decision_date)}` : '';
    const intl = x.applies_to_international === false ? ' (not for international applicants)' : '';
    return `${x.name}: ${when}${time}${dec}${intl}.`;
  });
  if (a.rolling) parts.push('Rolling admission: apply early, places can fill before the last date.');
  if (s(a.notes)) parts.push(stripMarkers(a.notes));
  return sourced(parts.join(' ') || null, a.source_url);
}
function decisionDates(r) {
  const a = r.application ?? {};
  const rounds = roundsOf(r).filter((x) => x.applies_to_international !== false).map((x) => ({
    round: x.name, deadline: x.deadline && ISO_DAY.test(x.deadline) ? x.deadline : null,
    decision_date: x.decision_date && ISO_DAY.test(x.decision_date) ? x.decision_date : null, decision_text: null,
  }));
  if (!rounds.length) return null;
  return { cycle: '2026-27', rounds, policy: a.rolling ? 'rolling' : rounds.some((x) => x.decision_date) ? 'fixed dates' : 'not published', source_url: s(a.source_url) };
}
function money(amount, currency, basis, year, url) {
  if (n(amount) == null || amount <= 0 || !s(currency)) return null;
  return { amount, currency: currency.toUpperCase(), basis, year: s(year), source_url: s(url) };
}
function costOf(r) {
  const c = r.costs ?? {};
  const total = /\b(total|whole|entire|full)\b[^.]*\b(program|programme|course)\b|\bprogram(?:me)? total\b/i.test(c.tuition_note ?? '') && !/per year|annual|shown here per year/i.test(c.tuition_note ?? '');
  const tuition = money(c.tuition_per_year, c.tuition_currency, total ? 'whole program (international)' : 'per year (international)', c.tuition_academic_year, c.source_url);
  const living = money(c.living_cost_per_year, c.living_currency ?? c.tuition_currency, 'per year', null, c.source_url);
  const notes = join2(s(c.tuition_note) && stripMarkers(c.tuition_note), s(c.living_source_note) && `Living cost: ${c.living_source_note}.`);
  return tuition || living || notes ? { tuition, living, notes } : null;
}
function feeOf(r) {
  const c = r.costs ?? {};
  const fee = n(c.application_fee) != null ? (c.application_fee === 0 ? 'No application fee.' : `${(s(c.fee_currency) ?? '').toUpperCase()} ${c.application_fee}`.trim()) : null;
  return sourced(fee, c.source_url);
}
function otherReqs(r) {
  const el = r.eligibility_indonesia ?? {};
  const ug = r.level === 'undergraduate';
  const SMA = { yes: 'Ijazah SMA accepted for direct entry.', no: 'Ijazah SMA alone is not enough for direct entry.', with_conditions: 'Ijazah SMA accepted with conditions.', unknown: null };
  const FOUND = { yes: 'A foundation year (or A-levels/IB) is needed first.', depends: 'A foundation year may be needed, depending on your grades and course.', no: null, unknown: null };
  const S1 = { yes: 'A 4-year Indonesian S1 is accepted.', with_conditions: 'An Indonesian S1 is accepted with conditions.', unknown: null };
  const docs = (r.other_documents ?? []).filter(Boolean);
  const faculty = (r.undergrad_faculty_notes ?? []).map((f) => `${f.faculty}: ${f.note}`).join('; ');
  const text = join2(
    ug ? SMA[el.ijazah_sma_accepted] : S1[el.indonesian_bachelor_accepted],
    ug ? FOUND[el.foundation_required] : null,
    ug && el.accepted_alternatives?.length ? `Also accepted: ${el.accepted_alternatives.join(', ')}.` : null,
    s(el.academic_requirement_note) && stripMarkers(el.academic_requirement_note),
    docs.length ? `Documents: ${docs.join(', ')}.` : null,
    faculty ? `By faculty: ${faculty}.` : null,
  );
  return sourced(text, el.source_url);
}
function scholarshipsOf(r) {
  return (r.funding?.scholarships ?? []).filter((x) => s(x?.name)).map((x) => ({
    name: x.name, amount: s(x.amount_text),
    eligibility: join2(x.auto_considered ? 'Considered automatically.' : null, x.deadline ? `Deadline ${x.deadline}.` : null),
    international_ok: typeof x.international_eligible === 'boolean' ? x.international_eligible : null, source_url: s(x.url),
  }));
}
const AID = { yes: 'Need-based aid is open to international students.', limited: 'Need-based aid for international students is limited.', no: 'No need-based aid for international students.' };

export function toRow(r, ref) {
  const p = r.program;
  const ug = r.level === 'undergraduate';
  const programName = ug ? "Bachelor's degrees (first-year entry)" : stripMarkers(p.name);
  const interview = r.interview ?? {};
  const IV = { none: 'No interview.', by_invitation: 'Interview by invitation.', required: 'Interview required.', video_assessment: 'Video assessment.' };
  const rec = r.recommendations ?? {};
  const data = {
    school: r.school.name, full_name: r.school.name, program_name: programName, degree_type: DEGREE[p.degree_type],
    country: r.school.country, city: s(r.school.city), field_group: p.field_group,
    deadlines: deadlinesText(r), application_fee: feeOf(r), tests: testsOf(r), english: englishOf(r.english), essays: essaysOf(r),
    interview: sourced(join2(IV[interview.type], s(interview.note)), interview.source_url),
    recommendations: sourced(join2(n(rec.count) != null ? `${rec.count}${s(rec.from) ? ` (${rec.from})` : ''}.` : null, s(rec.note)), rec.source_url),
    other_requirements: otherReqs(r), notes: s(r.notes) ? stripMarkers(r.notes) : null,
    cost: costOf(r), fee_waiver: sourced(s(r.costs?.fee_waiver_note), r.costs?.source_url), scholarships: scholarshipsOf(r),
    lpdp: ug ? null : lpdpFor(ref, r.school.name, r.school.country),
    application_system: (r.application?.platforms ?? []).join(', ') || null,
    apply_url: s(r.application?.apply_url),
    aid_policy: sourced(join2(AID[r.funding?.need_based_aid_for_international], s(r.funding?.note)), null),
    outcomes: r.outcomes ?? null,
    // Never shown to students (lib/programs.ts does not read internal_notes): kept for the weekly check.
    internal_notes: { record_id: r.record_id, confidence: r.status?.confidence ?? null, last_verified: r.status?.last_verified ?? null, gaps: r.status?.gaps ?? [] },
  };
  return {
    school_name: r.school.name, program_name: programName, degree_type: DEGREE[p.degree_type], format: s(p.format),
    duration: n(p.duration_months) != null ? `${p.duration_months} months` : null, intake: (p.start_terms ?? []).join(', ') || null,
    program_url: s(p.program_url), data, decision_dates: decisionDates(r), collected_on: r.status?.last_verified ?? today, research_key: r.record_id,
  };
}

/* ------------------------------------------------------------------ main */
const recs = loadRecords();
const ref = loadReference();
const seen = new Map();
for (const r of recs) {
  check(r);
  if (seen.has(r.record_id)) err(r.record_id, `duplicate record_id (also in ${seen.get(r.record_id)})`);
  seen.set(r.record_id, r._file);
}
let removed = [];
let pick = recs;
if (since) {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' });
  const files = git('diff', '--name-only', since, '--', 'data/school-catalogue/universities').split('\n').filter(Boolean);
  const old = new Map();
  for (const f of files) {
    let txt = null;
    try { txt = git('show', `${since}:${f}`); } catch { continue; } // new file
    for (const r of JSON.parse(txt).records) old.set(r.record_id, JSON.stringify(r));
  }
  const now = new Map(recs.map((r) => { const { _file, ...rest } = r; return [r.record_id, JSON.stringify(rest)]; }));
  const touched = new Set(files.map((f) => f.replace(/^data\/school-catalogue\//, '')));
  pick = recs.filter((r) => touched.has(r._file) && old.get(r.record_id) !== now.get(r.record_id));
  removed = [...old.keys()].filter((id) => !now.has(id));
  console.log(`Since ${since}: ${pick.length} changed or new records, ${removed.length} removed.`);
}
const rows = pick.filter((r) => !isCurated(r.record_id)).map((r) => toRow(r, ref));
const keys = new Set();
for (const row of rows) { const k = `${row.school_name}|${row.program_name}`; if (keys.has(k)) err(row.research_key, `duplicate school+program: ${k}`); keys.add(k); }

const errors = problems.filter((p) => p.level === 'error');
const conf = recs.reduce((a, r) => ((a[r.status?.confidence ?? 'none'] = (a[r.status?.confidence ?? 'none'] ?? 0) + 1), a), {});
console.log(`${recs.length} records from ${new Set(recs.map((r) => r.school.name)).size} universities; ${rows.length} rows to load (${recs.length - rows.length} already curated by hand, skipped).`);
console.log(`Confidence: ${JSON.stringify(conf)}. Errors: ${errors.length}. Warnings: ${problems.length - errors.length}.`);
for (const p of errors) console.log(`  ERROR ${p.id}: ${p.msg}`);
if (args.includes('--verbose')) for (const p of problems.filter((x) => x.level === 'warn')) console.log(`  warn  ${p.id}: ${p.msg}`);
if (errors.length) process.exit(1);

if (outName) {
  const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
  const j = (v) => (v == null ? 'null' : `${q(JSON.stringify(v))}::jsonb`);
  const value = (r) => `(${[q(r.school_name), q(r.program_name), q(r.degree_type), q(r.format), q(r.duration), q(r.intake), q(r.program_url), j(r.data), j(r.decision_dates), `date ${q(r.collected_on)}`, q(r.research_key)].join(',')})`;
  // The Supabase SQL editor struggles with very large scripts, so big builds are split into parts of about 120 programs.
  const PER = 120;
  const parts = [];
  for (let i = 0; i < Math.max(rows.length, 1); i += PER) parts.push(rows.slice(i, i + PER));
  const base = outName.replace(/\.sql$/, '');
  parts.forEach((chunk, i) => {
    const name = parts.length > 1 ? `${base}_part${i + 1}.sql` : `${base}.sql`;
    const head = `-- ${name.replace(/\.sql$/, '')}: researched catalogue${parts.length > 1 ? `, part ${i + 1} of ${parts.length}` : ''} (${chunk.length} programs).
-- Generated by scripts/school-data/build.mjs from data/school-catalogue on ${today}. Do not edit by hand: change the data files and rebuild.
-- Upserts on (school_name, program_name), so it is safe to run again and a newer build refreshes the same rows. Run the parts in order.
`;
    const setup = i === 0 ? `alter table public.program_requirements add column if not exists research_key text;
create unique index if not exists program_requirements_research_key_idx on public.program_requirements (research_key) where research_key is not null;
${removed.length ? `delete from public.program_requirements where research_key in (${removed.map(q).join(', ')});\n` : ''}` : '';
    // A renamed school or program keeps its row (and anything linked to its id): rename it by research_key first,
    // so the upsert below matches it instead of inserting a duplicate research_key.
    const rename = chunk.length ? `
update public.program_requirements p set school_name = v.school_name, program_name = v.program_name
from (values
${chunk.map((r) => `(${[q(r.research_key), q(r.school_name), q(r.program_name)].join(',')})`).join(',\n')}
) as v(research_key, school_name, program_name)
where p.research_key = v.research_key and (p.school_name, p.program_name) is distinct from (v.school_name, v.program_name);
` : '';
    const ins = chunk.length ? `${rename}
insert into public.program_requirements (school_name, program_name, degree_type, format, duration, intake, program_url, data, decision_dates, collected_on, research_key) values
${chunk.map(value).join(',\n')}
on conflict (school_name, program_name) do update set
  degree_type = excluded.degree_type, format = excluded.format, duration = excluded.duration, intake = excluded.intake,
  program_url = excluded.program_url, data = excluded.data, decision_dates = excluded.decision_dates,
  collected_on = excluded.collected_on, research_key = excluded.research_key;
` : '-- no changed rows\n';
    const sql = head + setup + ins;
    writeFileSync(join(ROOT, 'supabase', 'migrations', name), sql);
    console.log(`Wrote supabase/migrations/${name} (${(sql.length / 1024).toFixed(0)} KB).`);
  });
}
