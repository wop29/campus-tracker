// Runs the migrations in an in-memory Postgres (PGlite) and tests RLS + business rules as two users.
// Usage: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'migrations');
const db = new PGlite();
const results = [];
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';

// Minimal stand-ins for the schemas Supabase provides
await db.exec(`
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
  alter table storage.objects enable row level security;
  create role authenticated nologin;
`);
for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) await db.exec(readFileSync(path.join(dir, f), 'utf8'));
await db.exec(`
  grant usage on schema public, auth, storage to authenticated;
  grant all on all tables in schema public to authenticated;
  grant all on all tables in schema storage to authenticated;
  grant execute on all functions in schema public to authenticated;
  grant execute on function auth.uid() to authenticated;
  insert into auth.users values ('${A}','a@test.dev'),('${B}','b@test.dev');
`);

async function as(uid, sql, params) {
  await db.exec(`select set_config('request.jwt.claim.sub','${uid}', false); set role authenticated;`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role;'); }
}
async function test(name, fn) {
  try { await fn(); results.push([name, 'PASS']); } catch (e) { results.push([name, 'FAIL', e.message.split('\n')[0]]); }
}
const ok = (c, m) => { if (!c) throw new Error(m); };
async function rejects(promise, match) {
  try { await promise; } catch (e) { if (!match || new RegExp(match, 'i').test(e.message)) return; throw new Error('wrong error: ' + e.message); }
  throw new Error('expected rejection but it succeeded');
}

let schoolA, appA;
await test('signup trigger creates public.users row', async () => {
  const r = await db.query('select count(*)::int n from public.users'); ok(r.rows[0].n === 2, 'users rows: ' + r.rows[0].n);
});
await test('seed_my_schools creates 26 schools and is idempotent', async () => {
  const r1 = (await as(A, 'select public.seed_my_schools() n')).rows[0].n; const r2 = (await as(A, 'select public.seed_my_schools() n')).rows[0].n;
  ok(r1 === 26 && r2 === 0, `got ${r1} then ${r2}`);
});
await test('RLS: user B cannot see user A schools', async () => {
  const r = await as(B, 'select count(*)::int n from public.schools'); ok(r.rows[0].n === 0, 'B sees ' + r.rows[0].n);
});
await test('RLS: B cannot insert a row claiming A as owner', async () => {
  await rejects(as(B, `insert into public.schools(user_id,name) values ('${A}','Hack')`), 'row-level security');
});
await test('RLS: B cannot update or delete A rows (0 rows affected)', async () => {
  const u = await as(B, `update public.schools set name='x' where user_id='${A}'`); const d = await as(B, `delete from public.schools where user_id='${A}'`);
  ok(u.affectedRows === 0 && d.affectedRows === 0, 'affected ' + u.affectedRows + '/' + d.affectedRows);
});
schoolA = (await as(A, `select id from public.schools where short_name='Johnson'`)).rows[0].id;
await test('creating an application auto-creates 17 default requirements', async () => {
  const r = await as(A, `insert into public.applications(school_id, round) values ($1,'Round 1') returning id`, [schoolA]); appA = r.rows[0].id;
  const c = await as(A, 'select count(*)::int n, count(*) filter (where mandatory)::int m from public.application_requirements where application_id=$1', [appA]);
  ok(c.rows[0].n === 17, 'count ' + c.rows[0].n); ok(c.rows[0].m === 14, 'mandatory ' + c.rows[0].m);
});
await test('duplicate application (same school/program/intake/round) is rejected', async () => {
  await rejects(as(A, `insert into public.applications(school_id, round) values ($1,'Round 1')`, [schoolA]), 'duplicate|unique');
});
await test('cannot mark Ready while mandatory requirements are open', async () => {
  await rejects(as(A, `update public.applications set stage='ready' where id=$1`, [appA]), 'mandatory');
});
await test('cannot mark Submitted without explicit confirmation', async () => {
  await rejects(as(A, `update public.applications set stage='submitted' where id=$1`, [appA]), 'confirmed');
});
await test('can mark Ready after all mandatory requirements are complete', async () => {
  await as(A, `update public.application_requirements set status='complete' where application_id=$1 and mandatory`, [appA]);
  await as(A, `update public.applications set stage='ready' where id=$1`, [appA]);
  const r = await as(A, 'select stage from public.applications where id=$1', [appA]); ok(r.rows[0].stage === 'ready', r.rows[0].stage);
});
await test('requirement completed_at is set on completion and cleared on reopen', async () => {
  const r = await as(A, `select completed_at from public.application_requirements where application_id=$1 and name='Resume'`, [appA]); ok(r.rows[0].completed_at, 'no completed_at');
  await as(A, `update public.application_requirements set status='in_progress' where application_id=$1 and name='Resume'`, [appA]);
  const r2 = await as(A, `select completed_at from public.application_requirements where application_id=$1 and name='Resume'`, [appA]); ok(r2.rows[0].completed_at === null, 'not cleared');
  await as(A, `update public.application_requirements set status='complete' where application_id=$1 and name='Resume'`, [appA]);
});
await test('Submitted succeeds with confirmation and sets submitted_at', async () => {
  await as(A, `update public.applications set stage='submitted', submission_confirmed_at=now(), confirmation_number='ABC123' where id=$1`, [appA]);
  const r = await as(A, 'select submitted_at from public.applications where id=$1', [appA]); ok(r.rows[0].submitted_at, 'submitted_at missing');
});
let essayId;
await test('essay: each saved draft creates a new immutable version with word count', async () => {
  const e = await as(A, `insert into public.essays(application_id,title,draft,word_limit) values ($1,'Goals','one two three',500) returning id`, [appA]); essayId = e.rows[0].id;
  await as(A, `update public.essays set draft='one two three four five', change_notes='expanded' where id=$1`, [essayId]);
  await as(A, `update public.essays set status='revision' where id=$1`, [essayId]);   // no draft change: no new version
  const v = await as(A, 'select version_number, word_count, change_notes from public.essay_versions where essay_id=$1 order by 1', [essayId]);
  ok(v.rows.length === 2, 'versions ' + v.rows.length); ok(v.rows[0].word_count === 3 && v.rows[1].word_count === 5, JSON.stringify(v.rows)); ok(v.rows[1].change_notes === 'expanded', 'notes');
});
await test('essay versions cannot be edited', async () => {
  await rejects(as(A, `update public.essay_versions set text='tampered' where essay_id=$1`, [essayId]), 'immutable');
});
await test('deleting an application keeps the essay (reusable)', async () => {
  const app2 = (await as(A, `insert into public.applications(school_id, round) values ($1,'Round 2') returning id`, [schoolA])).rows[0].id;
  const e = (await as(A, `insert into public.essays(application_id,title) values ($1,'Reusable') returning id`, [app2])).rows[0].id;
  await as(A, 'delete from public.applications where id=$1', [app2]);
  const r = await as(A, 'select application_id from public.essays where id=$1', [e]); ok(r.rows.length === 1 && r.rows[0].application_id === null, 'essay lost or still linked');
});
await test('cross-user foreign key is blocked (B cannot attach data to A application)', async () => {
  await rejects(as(B, `insert into public.deadlines(application_id, due_at) values ($1, now())`, [appA]), 'another user|row-level|owned');
  await rejects(as(B, `insert into public.essays(application_id,title) values ($1,'x')`, [appA]), 'another user|owned');
});
await test('audit log records changes and users cannot write or read others logs', async () => {
  const l = await as(A, 'select count(*)::int n from public.activity_logs'); ok(l.rows[0].n > 5, 'logs ' + l.rows[0].n);
  const lb = await as(B, 'select count(*)::int n from public.activity_logs'); ok(lb.rows[0].n === 0, 'B sees logs');
  await rejects(as(A, `insert into public.activity_logs(user_id,table_name,action) values ('${A}','x','y')`), 'row-level security');
});
await test('input constraints: negative fee, bad stage, GPA above scale, end before start', async () => {
  await rejects(as(A, `update public.applications set application_fee=-5 where id=$1`, [appA]), 'check');
  await rejects(as(A, `update public.applications set stage='bogus' where id=$1`, [appA]), 'check');
  await rejects(as(A, `insert into public.education_records(institution,gpa,gpa_scale) values ('X',5,4)`), 'check');
  await rejects(as(A, `insert into public.work_experiences(company,position,start_date,end_date) values ('X','Y','2024-01-01','2023-01-01')`), 'check');
});
await test('school data points require a source (name and url)', async () => {
  await rejects(as(A, `insert into public.school_admissions_data(school_id,field,value_num,source_name) values ($1,'avg_gmat',700,'x')`, [schoolA]), 'null|source_url');
  await as(A, `insert into public.school_admissions_data(school_id,field,value_num,source_name,source_url) values ($1,'deadline_r3',700,'Official class profile','https://example.edu')`, [schoolA]);
});
await test('saved comparison limited to 2-5 schools', async () => {
  const ids = (await as(A, 'select id from public.schools limit 6')).rows.map((r) => r.id);
  await rejects(as(A, `insert into public.saved_comparisons(name,school_ids) values ('big',$1)`, [ids]), 'check');
  await as(A, `insert into public.saved_comparisons(name,school_ids) values ('ok',$1)`, [ids.slice(0, 3)]);
});
await test('storage policy: user can only write under own folder', async () => {
  await as(A, `insert into storage.objects(bucket_id,name) values ('documents','${A}/resume.pdf')`);
  await rejects(as(A, `insert into storage.objects(bucket_id,name) values ('documents','${B}/steal.pdf')`), 'row-level security');
  const r = await as(B, `select count(*)::int n from storage.objects`); ok(r.rows[0].n === 0, 'B can list A files');
});

await test('applications module: submission columns, decision upsert and scholarship_decision check', async () => {
  const r = await as(A, `insert into public.applications(school_id, round) values ($1,'Round 2') returning id`, [schoolA]); const id = r.rows[0].id;
  await as(A, `update public.applications set submission_confirmed_at=now(), confirmation_number='C-1', final_essay_versions='{"e":2}', submission_checklist='{"fee":true}', submission_notes='n', stage='submitted' where id=$1`, [id]);
  const g = await as(A, `select stage, submitted_at, final_essay_versions->>'e' v from public.applications where id=$1`, [id]); ok(g.rows[0].stage === 'submitted' && g.rows[0].submitted_at && g.rows[0].v === '2', 'submission columns');
  await as(A, `insert into public.admissions_decisions(application_id, decision) values ($1,'awaiting') on conflict (application_id) do update set decision=excluded.decision`, [id]);
  await as(A, `insert into public.admissions_decisions(application_id, decision) values ($1,'waitlisted') on conflict (application_id) do update set decision=excluded.decision, waitlist_contact='x'`, [id]);
  const d = await as(A, `select count(*)::int n, max(decision) dec, max(waitlist_contact) c from public.admissions_decisions where application_id=$1`, [id]); ok(d.rows[0].n === 1 && d.rows[0].dec === 'waitlisted' && d.rows[0].c === 'x', 'one decision row');
  await rejects(as(A, `update public.admissions_decisions set scholarship_decision='bogus' where application_id=$1`, [id]), 'check');
  await as(A, `update public.applications set stage='waitlisted' where id=$1`, [id]);
});

await test('BUG-001: cannot create an application directly in Ready or Submitted stage (guard must also run on INSERT)', async () => {
  await rejects(as(A, `insert into public.applications(school_id, round, stage) values ($1,'Round 9','ready')`, [schoolA]), 'mandatory|ready');
  await rejects(as(A, `insert into public.applications(school_id, round, stage) values ($1,'Round 8','submitted')`, [schoolA]), 'confirmed');
});

// ---- Gamification (018) ----
const xpBase = {};
const xpRaw = async (uid, kind) => (await as(uid, `select count(*)::int n, coalesce(sum(points),0)::int p from public.xp_events where kind=$1`, [kind])).rows[0];
for (const k of ['requirement_complete','task_done','essay_first_version','essay_version','essay_approved','story_created','profile_education','profile_work','profile_test','career_goals_filled','sourced_data_point','recommender_added','recommendation_submitted','interview_completed','interview_feedback','scholarship_applied','expense_paid','decision_admitted','application_submitted']) xpBase[k] = await xpRaw(A, k);
/** XP earned for a kind since the start of the gamification tests (earlier tests already generated some real events). */
const xpOf = async (uid, kind) => { const r = await xpRaw(uid, kind), b = xpBase[kind] ?? { n: 0, p: 0 }; return { n: r.n - b.n, p: r.p - b.p }; };
let gApp, gReq;
await test('XP: completing a mandatory requirement awards +15 once; reopen and re-complete awards nothing more', async () => {
  gApp = (await as(A, `insert into public.applications(school_id, round) values ($1,'XP round') returning id`, [schoolA])).rows[0].id;
  gReq = (await as(A, `select id from public.application_requirements where application_id=$1 and mandatory order by sort_order limit 1`, [gApp])).rows[0].id;
  ok((await xpOf(A, 'requirement_complete')).n === 0, 'XP before completion');
  await as(A, `update public.application_requirements set status='complete' where id=$1`, [gReq]);
  let r = await xpOf(A, 'requirement_complete'); ok(r.n === 1 && r.p === 15, `after complete ${r.n}/${r.p}`);
  await as(A, `update public.application_requirements set status='in_progress' where id=$1`, [gReq]);
  await as(A, `update public.application_requirements set status='complete' where id=$1`, [gReq]);
  await as(A, `update public.application_requirements set notes='edited' where id=$1`, [gReq]);
  r = await xpOf(A, 'requirement_complete'); ok(r.n === 1 && r.p === 15, `after reopen ${r.n}/${r.p}`);
});
await test('XP: optional requirement is +10; waived and soft-deleted applications earn nothing', async () => {
  const opt = (await as(A, `select id from public.application_requirements where application_id=$1 and not mandatory limit 1`, [gApp])).rows[0].id;
  await as(A, `update public.application_requirements set status='complete' where id=$1`, [opt]);
  const o = (await as(A, `select points from public.xp_events where source_id=$1`, [opt])).rows; ok(o.length === 1 && o[0].points === 10, 'optional points ' + JSON.stringify(o));
  const w = (await as(A, `select id from public.application_requirements where application_id=$1 and mandatory and status='not_started' limit 1`, [gApp])).rows[0].id;
  await as(A, `update public.application_requirements set status='waived' where id=$1`, [w]);
  ok((await as(A, `select count(*)::int n from public.xp_events where source_id=$1`, [w])).rows[0].n === 0, 'waived earned XP');
  const dead = (await as(A, `insert into public.applications(school_id, round) values ($1,'Dead') returning id`, [schoolA])).rows[0].id;
  await as(A, `update public.applications set deleted_at=now() where id=$1`, [dead]);
  const dr = (await as(A, `select id from public.application_requirements where application_id=$1 limit 1`, [dead])).rows[0].id;
  await as(A, `update public.application_requirements set status='complete' where id=$1`, [dr]);
  ok((await as(A, `select count(*)::int n from public.xp_events where source_id=$1`, [dr])).rows[0].n === 0, 'soft-deleted app requirement earned XP');
});
await test('XP: task done +10 once', async () => {
  const t = (await as(A, `insert into public.application_tasks(application_id,title) values ($1,'t') returning id`, [gApp])).rows[0].id;
  ok((await xpOf(A, 'task_done')).n === 0, 'earned on create');
  await as(A, `update public.application_tasks set status='done' where id=$1`, [t]);
  await as(A, `update public.application_tasks set status='todo' where id=$1`, [t]);
  await as(A, `update public.application_tasks set status='done' where id=$1`, [t]);
  const r = await xpOf(A, 'task_done'); ok(r.n === 1 && r.p === 10, `${r.n}/${r.p}`);
});
await test('XP: essay first version +10 (empty draft earns nothing), later versions +3 each, approved +20 once', async () => {
  const e = (await as(A, `insert into public.essays(application_id,title,draft) values ($1,'XP essay','')`, [gApp]).then(() => as(A, `select id from public.essays where title='XP essay'`))).rows[0].id;
  ok((await xpOf(A, 'essay_first_version')).n === 0, 'empty draft earned XP');
  await as(A, `update public.essays set draft='one two three' where id=$1`, [e]);
  await as(A, `update public.essays set draft='one two three four' where id=$1`, [e]);
  await as(A, `update public.essays set draft='one two three four five' where id=$1`, [e]);
  const f = await xpOf(A, 'essay_first_version'), v = await xpOf(A, 'essay_version');
  ok(f.n === 1 && f.p === 10, `first ${f.n}/${f.p}`); ok(v.n === 2 && v.p === 6, `later ${v.n}/${v.p}`);
  await as(A, `update public.essays set status='approved' where id=$1`, [e]);
  await as(A, `update public.essays set status='revision' where id=$1`, [e]);
  await as(A, `update public.essays set status='approved' where id=$1`, [e]);
  const a = await xpOf(A, 'essay_approved'); ok(a.n === 1 && a.p === 20, `approved ${a.n}/${a.p}`);
});
await test('XP: story +10, profile rows +5, career goals +15 only when filled and only once, sourced data +5', async () => {
  await as(A, `insert into public.story_bank(title,category) values ('s','leadership')`);
  await as(A, `insert into public.education_records(institution) values ('Uni')`);
  await as(A, `insert into public.work_experiences(company,position) values ('Co','Analyst')`);
  await as(A, `insert into public.test_scores(test_type,overall) values ('GMAT',700)`);
  ok((await xpOf(A, 'story_created')).p === 10 && (await xpOf(A, 'profile_education')).p === 5 && (await xpOf(A, 'profile_work')).p === 5 && (await xpOf(A, 'profile_test')).p === 5, 'row XP');
  const g = (await as(A, `insert into public.career_goals(why_mba) values ('because') returning id`)).rows[0].id;
  ok((await xpOf(A, 'career_goals_filled')).n === 0, 'partial goals earned XP');
  await as(A, `update public.career_goals set short_term_goal='s', long_term_goal='l' where id=$1`, [g]);
  await as(A, `update public.career_goals set long_term_goal='l2' where id=$1`, [g]);
  const c = await xpOf(A, 'career_goals_filled'); ok(c.n === 1 && c.p === 15, `goals ${c.n}/${c.p}`);
  await as(A, `insert into public.school_admissions_data(school_id,field,value_num,source_name,source_url) values ($1,'gmat_avg',700,'Class profile','https://example.edu/p')`, [schoolA]);
  ok((await xpOf(A, 'sourced_data_point')).p === 5, 'sourced data XP');
});
await test('XP: recommender +5, recommendation submitted +25 once, interview completed +20, feedback +5, scholarship applied +30, expense paid +5, admitted +200', async () => {
  const rc = (await as(A, `insert into public.recommenders(name) values ('Boss') returning id`)).rows[0].id;
  const rec = (await as(A, `insert into public.recommendations(recommender_id,application_id) values ($1,$2) returning id`, [rc, gApp])).rows[0].id;
  await as(A, `update public.recommendations set status='submitted' where id=$1`, [rec]);
  await as(A, `update public.recommendations set status='in_progress' where id=$1`, [rec]);
  await as(A, `update public.recommendations set status='submitted' where id=$1`, [rec]);
  const iv = (await as(A, `insert into public.interview_sessions(application_id) values ($1) returning id`, [gApp])).rows[0].id;
  await as(A, `update public.interview_sessions set status='completed' where id=$1`, [iv]);
  const q = (await as(A, `insert into public.interview_questions(session_id,category,question) values ($1,'x','why') returning id`, [iv])).rows[0].id;
  await as(A, `insert into public.interview_feedback(question_id,feedback) values ($1,'ok')`, [q]);
  const sc = (await as(A, `insert into public.scholarships(name) values ('S') returning id`)).rows[0].id;
  await as(A, `update public.scholarships set status='applied' where id=$1`, [sc]);
  const ex = (await as(A, `insert into public.expenses(category,estimated_cost) values ('test_fee',100) returning id`)).rows[0].id;
  await as(A, `update public.expenses set payment_status='paid' where id=$1`, [ex]);
  await as(A, `insert into public.admissions_decisions(application_id, decision) values ($1,'admitted') on conflict (application_id) do update set decision=excluded.decision`, [gApp]);
  const exp = { recommender_added: 5, recommendation_submitted: 25, interview_completed: 20, interview_feedback: 5, scholarship_applied: 30, expense_paid: 5, decision_admitted: 200 };
  for (const [k, p] of Object.entries(exp)) { const r = await xpOf(A, k); ok(r.n === 1 && r.p === p, `${k} ${r.n}/${r.p}`); }
});
await test('XP: submitting an application awards +100 exactly once', async () => {
  const id = (await as(A, `insert into public.applications(school_id, round) values ($1,'Submit XP') returning id`, [schoolA])).rows[0].id;
  ok((await xpOf(A, 'application_submitted')).n === 0, 'earned before submit');
  await as(A, `update public.applications set submission_confirmed_at=now(), stage='submitted' where id=$1`, [id]);
  await as(A, `update public.applications set stage='preparing' where id=$1`, [id]);
  await as(A, `update public.applications set stage='submitted' where id=$1`, [id]);
  const r = await xpOf(A, 'application_submitted'); ok(r.n === 1 && r.p === 100, `${r.n}/${r.p}`);
});
await test('XP: per-day cap stops bulk creation farming (story_created max 10 per day)', async () => {
  for (let i = 0; i < 14; i++) await as(A, `insert into public.story_bank(title,category) values ('bulk ${i}','teamwork')`);
  const r = await xpOf(A, 'story_created'); ok(r.n === 10, `stories earned ${r.n} events`);
});
await test('XP: user cannot insert, update or delete xp_events directly', async () => {
  await rejects(as(A, `insert into public.xp_events(kind,points,source_id) values ('fake',9999,gen_random_uuid())`), 'row-level security');
  await rejects(as(A, `insert into public.xp_events(user_id,kind,points,source_id) values ('${B}','fake',9999,gen_random_uuid())`), 'row-level security');
  const before = (await as(A, `select coalesce(sum(points),0)::int s from public.xp_events`)).rows[0].s;
  const u = await as(A, `update public.xp_events set points=99999`); const d = await as(A, `delete from public.xp_events`);
  ok(u.affectedRows === 0 && d.affectedRows === 0, `affected ${u.affectedRows}/${d.affectedRows}`);
  ok((await as(A, `select coalesce(sum(points),0)::int s from public.xp_events`)).rows[0].s === before, 'total changed');
});
await test('XP: award_xp cannot be called directly (not via rpc)', async () => {
  await rejects(as(A, `select public.award_xp('${A}','fake',500,'x',gen_random_uuid())`), 'trigger|permission');
});
await test('XP: user B cannot see user A events and starts at zero', async () => {
  const b = await as(B, `select count(*)::int n from public.xp_events`); ok(b.rows[0].n === 0, 'B sees ' + b.rows[0].n);
  const a = await as(A, `select count(*)::int n from public.xp_events`); ok(a.rows[0].n > 5, 'A has events');
});
await test('XP: update_gamification_settings merges without clobbering other settings, validates and never lowers last_seen_xp', async () => {
  await as(B, `insert into public.applicant_profiles(settings) values ('{"base_currency":"EUR","gamification":{"other":1}}')`);
  const r1 = (await as(B, `select public.update_gamification_settings('{"daily_goal_xp":50,"last_seen_xp":120}') r`)).rows[0].r; ok(r1.daily_goal_xp === 50 && r1.other === 1, 'merge ' + JSON.stringify(r1));
  const r2 = (await as(B, `select public.update_gamification_settings('{"last_seen_xp":40}') r`)).rows[0].r; ok(r2.last_seen_xp === 120 && r2.daily_goal_xp === 50, 'monotonic ' + JSON.stringify(r2));
  ok((await as(B, `select settings->>'base_currency' c from public.applicant_profiles`)).rows[0].c === 'EUR', 'clobbered other keys');
  await rejects(as(B, `select public.update_gamification_settings('{"daily_goal_xp":5}')`), 'daily_goal_xp');
  await rejects(as(B, `select public.update_gamification_settings('{"daily_goal_xp":500}')`), 'daily_goal_xp');
  await rejects(as(B, `select public.update_gamification_settings('{"daily_goal_xp":"30"}')`), 'daily_goal_xp');
  const C = '33333333-3333-3333-3333-333333333333';
  await db.exec(`insert into auth.users values ('${C}','c@test.dev'); `);
  const r3 = (await as(C, `select public.update_gamification_settings('{"last_seen_level":2}') r`)).rows[0].r; ok(r3.last_seen_level === 2, 'upsert missing profile');
});

await test('021: program_requirements readable by signed-in users, not writable', async () => {
  await db.query(`insert into public.program_requirements(school_name, program_name, degree_type, data, class_profile) values ('Cornell Johnson','Test MBA','mba','{"essays":{"items":[]}}','{"gmat_median":700}')`);
  const r = await as(B, `select count(*)::int n, max(collected_on)::text d, max((class_profile->>'gmat_median')::int) g from public.program_requirements where program_name='Test MBA'`);
  ok(r.rows[0].n === 1 && r.rows[0].d === '2026-11-16' && r.rows[0].g === 700, JSON.stringify(r.rows[0]));
  await rejects(as(A, `insert into public.program_requirements(school_name, program_name, data) values ('x','y','{}')`), 'row-level security');
  const u = await as(A, `update public.program_requirements set program_name='hacked'`); const d = await as(A, `delete from public.program_requirements`);
  ok(u.affectedRows === 0 && d.affectedRows === 0, `affected ${u.affectedRows}/${d.affectedRows}`);
});
await test('021: starting from a program replaces only that application\'s default requirements; Ready guard still applies', async () => {
  const pid = (await db.query(`select id from public.program_requirements where program_name='Test MBA'`)).rows[0].id;
  const other = (await as(A, `select count(*)::int n from public.application_requirements where application_id=$1`, [appA])).rows[0].n;
  const app = (await as(A, `insert into public.applications(school_id, program, intake, program_requirement_id) values ($1,'Test MBA','Fall 2027',$2) returning id`, [schoolA, pid])).rows[0].id;
  const e = (await as(A, `insert into public.essays(application_id, school_id, title, prompt, word_limit) values ($1,$2,'Essay 1: Why us?','Why us?',300) returning id`, [app, schoolA])).rows[0].id;
  await as(A, `delete from public.application_requirements where application_id=$1 and is_default`, [app]);
  await as(A, `insert into public.application_requirements(application_id,name,category,mandatory,notes,sort_order,is_default,essay_id) values
    ($1,'GMAT/GRE','tests',true,'GMAT or GRE required',1,false,null),($1,'Essay 1: Why us?','essays',true,'Why us? Limit: 300 words',2,false,$2),
    ($1,'Interview','other',false,'By invitation',3,false,null),($1,'Submission confirmation','other',true,'',4,true,null)`, [app, e]);
  const c = await as(A, `select count(*)::int n, count(*) filter (where is_default)::int d from public.application_requirements where application_id=$1`, [app]);
  ok(c.rows[0].n === 4 && c.rows[0].d === 1, JSON.stringify(c.rows[0]));
  ok((await as(A, `select count(*)::int n from public.application_requirements where application_id=$1`, [appA])).rows[0].n === other, 'other application touched');
  await rejects(as(A, `update public.applications set stage='ready' where id=$1`, [app]), 'mandatory');
  await as(A, `update public.application_requirements set status='complete' where application_id=$1 and mandatory and name <> 'Submission confirmation'`, [app]);
  await as(A, `update public.applications set stage='ready' where id=$1`, [app]);
  await rejects(as(B, `insert into public.application_requirements(application_id,name) values ($1,'x')`, [app]), 'another user|row-level|owned');
  await db.query(`delete from public.program_requirements where id=$1`, [pid]);
  ok((await as(A, `select program_requirement_id from public.applications where id=$1`, [app])).rows[0].program_requirement_id === null, 'not set null');
});
await test('023: owner can submit straight from preparing with open mandatory items; confirmation still required; RLS kept', async () => {
  const app = (await as(A, `insert into public.applications(school_id, program, intake, round, stage) values ($1,'Simple MBA','Fall 2027','Round 2','preparing') returning id`, [schoolA])).rows[0].id;
  const open = (await as(A, `select count(*)::int n from public.application_requirements where application_id=$1 and mandatory and status not in ('complete','waived')`, [app])).rows[0].n;
  ok(open > 0, 'expected open mandatory requirements');
  await rejects(as(A, `update public.applications set stage='submitted' where id=$1`, [app]), 'confirmed');
  const b = await as(B, `update public.applications set stage='submitted', submission_confirmed_at=now(), submitted_at=date '2026-11-23' where id=$1`, [app]);
  ok(b.affectedRows === 0, 'another user could submit it');
  await as(A, `update public.applications set stage='submitted', submission_confirmed_at=now(), submitted_at=date '2026-11-23' where id=$1`, [app]);
  const g = (await as(A, `select stage, submitted_at::text d from public.applications where id=$1`, [app])).rows[0];
  ok(g.stage === 'submitted' && g.d === '2026-11-23', JSON.stringify(g));
  // outcome buttons: interview invite, then a final result, and back to preparing if it was a mistake
  await as(A, `insert into public.admissions_decisions(application_id, decision) values ($1,'awaiting') on conflict (application_id) do nothing`, [app]);
  await as(A, `update public.applications set stage='interview_invited' where id=$1`, [app]);
  await as(A, `update public.applications set stage='admitted' where id=$1`, [app]);
  await as(A, `update public.applications set stage='submitted' where id=$1`, [app]);
  await as(A, `update public.applications set stage='preparing', submission_confirmed_at=null, submitted_at=null where id=$1`, [app]);
  await as(A, `delete from public.admissions_decisions where application_id=$1`, [app]);
  ok((await as(A, `select stage from public.applications where id=$1`, [app])).rows[0].stage === 'preparing', 'undo submit');
});
await test('023: decision_dates on programs (read only), expected_result_on and result_round on applications; migration is idempotent', async () => {
  await db.exec(readFileSync(path.join(dir, '023_submit_simple.sql'), 'utf8'));
  await db.query(`insert into public.program_requirements(school_name, program_name, degree_type, data, decision_dates) values ('Duke Fuqua','Dates MBA','mba','{}',
    '{"cycle":"2026-2027","rounds":[{"round":"Round 2","deadline":"2027-01-06","decision_date":"2027-03-18","decision_text":null}],"policy":"Fixed dates","source_url":"https://example.edu/dates"}')`);
  const pid = (await db.query(`select id from public.program_requirements where program_name='Dates MBA'`)).rows[0].id;
  const r = (await as(B, `select decision_dates->'rounds'->0->>'decision_date' d from public.program_requirements where id=$1`, [pid])).rows[0];
  ok(r.d === '2027-03-18', JSON.stringify(r));
  const u = await as(A, `update public.program_requirements set decision_dates='{}' where id=$1`, [pid]); ok(u.affectedRows === 0, 'user could edit decision dates');
  const app = (await as(A, `insert into public.applications(school_id, program, intake, program_requirement_id) values ($1,'Dates MBA','Fall 2027',$2) returning id, expected_result_on, result_round`, [schoolA, pid])).rows[0];
  ok(app.expected_result_on === null && app.result_round === null, 'new columns should start empty');
  await as(A, `update public.applications set expected_result_on=date '2027-03-20', result_round='Round 2' where id=$1`, [app.id]);
  const g = (await as(A, `select expected_result_on::text d, result_round r from public.applications where id=$1`, [app.id])).rows[0];
  ok(g.d === '2027-03-20' && g.r === 'Round 2', JSON.stringify(g));
  const b = await as(B, `update public.applications set expected_result_on=date '2027-01-01' where id=$1`, [app.id]); ok(b.affectedRows === 0, 'another user could set the date');
  await db.query(`delete from public.program_requirements where id=$1`, [pid]);
});


// ---- 026: track-aware default checklist (agent E)
await test('026: undergrad owner gets the undergrad template; grad keeps the grad one; existing rows untouched; RLS kept; idempotent', async () => {
  const before = (await as(A, `select count(*)::int n, string_agg(name, '|' order by id) s from public.application_requirements`)).rows[0];
  await db.exec(readFileSync(path.join(dir, '026_undergrad_template.sql'), 'utf8'));
  const after = (await as(A, `select count(*)::int n, string_agg(name, '|' order by id) s from public.application_requirements`)).rows[0];
  ok(before.n === after.n && before.s === after.s, 'existing requirement rows changed');
  const prev = (await db.query(`select settings from public.applicant_profiles where user_id=$1`, [A])).rows[0]?.settings ?? null;
  const names = async (app) => (await as(A, `select name, mandatory from public.application_requirements where application_id=$1 order by sort_order`, [app])).rows;
  // grad (no profile or grad track)
  await as(A, `insert into public.applicant_profiles(user_id, settings) values ($1, '{"onboarding":{"track":"grad"}}') on conflict (user_id) do update set settings = jsonb_set(coalesce(public.applicant_profiles.settings,'{}'), '{onboarding}', coalesce(public.applicant_profiles.settings->'onboarding','{}') || '{"track":"grad"}')`, [A]);
  const g = (await as(A, `insert into public.applications(school_id, program, intake, round) values ($1,'Grad 026','Fall 2027','R1') returning id`, [schoolA])).rows[0].id;
  const gn = await names(g);
  ok(gn.length === 17 && gn.some((r) => r.name === 'GMAT/GRE') && gn.find((r) => r.name === 'Interview preparation')?.mandatory === false, 'grad template: ' + gn.map((r) => r.name).join(','));
  // undergrad
  await as(A, `update public.applicant_profiles set settings = jsonb_set(settings, '{onboarding,track}', '"undergrad"') where user_id=$1`, [A]);
  const u = (await as(A, `insert into public.applications(school_id, program, intake) values ($1,'Undergraduate (first-year)','Semester 1 2028 (Feb)') returning id`, [schoolA])).rows[0].id;
  const un = await names(u);
  const want = ['Application form', 'School transcripts (rapor) and translation', 'English test (IELTS/TOEFL/Duolingo)', 'SAT/ACT (if the school requires it)', 'Personal statement',
    'Counselor or teacher recommendation', 'Financial documents (bank statement or sponsor letter)', 'Passport copy', 'Application fee', 'Submission confirmation'];
  ok(JSON.stringify(un.map((r) => r.name)) === JSON.stringify(want), 'undergrad template: ' + un.map((r) => r.name).join(','));
  ok(!un.some((r) => /GMAT|Employment|Interview/.test(r.name)), 'MBA items in undergrad template');
  ok(un.find((r) => r.name.startsWith('SAT/ACT')).mandatory === false && un.filter((r) => r.mandatory).length === 9, 'mandatory flags');
  const owner = (await as(A, `select count(*)::int n from public.application_requirements where application_id=$1 and user_id=$2 and is_default`, [u, A])).rows[0].n;
  ok(owner === 10, 'rows not owned by A or not default: ' + owner);
  ok((await as(B, `select count(*)::int n from public.application_requirements where application_id=$1`, [u])).rows[0].n === 0, 'B can see A undergrad checklist');
  // ready guard still ignores Submission confirmation
  await as(A, `update public.application_requirements set status='complete' where application_id=$1 and mandatory and name <> 'Submission confirmation'`, [u]);
  await as(A, `update public.applications set stage='preparing' where id=$1`, [u]);
  await as(A, `update public.applications set stage='ready' where id=$1`, [u]);
  // an undergrad user starting a grad program gets the grad template; a grad user starting an undergrad program gets the undergrad one
  await db.query(`insert into public.program_requirements(school_name, program_name, degree_type, data) values ('UG Test Uni','BCom 026','undergrad','{}'), ('UG Test Uni','MBA 026','mba','{}')`);
  const ug = (await db.query(`select id from public.program_requirements where program_name='BCom 026'`)).rows[0].id;
  const mba = (await db.query(`select id from public.program_requirements where program_name='MBA 026'`)).rows[0].id;
  const m = (await as(A, `insert into public.applications(school_id, program, intake, program_requirement_id) values ($1,'MBA 026','Fall 2027',$2) returning id`, [schoolA, mba])).rows[0].id;
  ok((await names(m)).some((r) => r.name === 'GMAT/GRE'), 'grad program should use grad template');
  await as(A, `update public.applicant_profiles set settings = jsonb_set(settings, '{onboarding,track}', '"grad"') where user_id=$1`, [A]);
  const b = (await as(A, `insert into public.applications(school_id, program, intake, program_requirement_id) values ($1,'BCom 026','Fall 2027',$2) returning id`, [schoolA, ug])).rows[0].id;
  ok((await names(b)).some((r) => r.name === 'Passport copy'), 'undergrad program should use undergrad template');
  // B with no profile at all gets the grad template on their own application
  const bs = (await as(B, `insert into public.schools(name, country) values ('B 026 School','Australia') returning id`)).rows[0].id;
  const ba = (await as(B, `insert into public.applications(school_id, program, intake) values ($1,'MSc','Fall 2027') returning id`, [bs])).rows[0].id;
  ok((await as(B, `select count(*)::int n from public.application_requirements where application_id=$1`, [ba])).rows[0].n === 17, 'B default template');
  // clean up
  for (const id of [g, u, m, b]) await as(A, `delete from public.applications where id=$1`, [id]);
  await as(B, `delete from public.applications where id=$1`, [ba]); await as(B, `delete from public.schools where id=$1`, [bs]);
  await db.query(`delete from public.program_requirements where id in ($1,$2)`, [ug, mba]);
  if (prev == null) await db.query(`delete from public.applicant_profiles where user_id=$1`, [A]);
  else await db.query(`update public.applicant_profiles set settings=$2 where user_id=$1`, [A, prev]);
});
await test('028: new test types and planned tests (no date, no score); bad values rejected; RLS kept; idempotent', async () => {
  await db.exec(readFileSync(path.join(dir, '028_profile_tests.sql'), 'utf8'));
  for (const [t, o] of [['SAT', 1450], ['ACT', 32], ['PTE', 70], ['DUOLINGO', 125]]) await as(A, `insert into public.test_scores(test_type, overall, test_date) values ($1, $2, date '2026-05-01')`, [t, o]);
  const p = (await as(A, `insert into public.test_scores(test_type, status) values ('IELTS','planned') returning id, status, test_date, overall`)).rows[0];
  ok(p.status === 'planned' && p.test_date === null && p.overall === null, JSON.stringify(p));
  const d = (await as(A, `insert into public.test_scores(test_type) values ('TOEFL') returning status`)).rows[0]; ok(d.status === 'taken', 'default status ' + d.status);
  await rejects(as(A, `insert into public.test_scores(test_type) values ('XYZ')`), 'check');
  await rejects(as(A, `insert into public.test_scores(test_type, status) values ('SAT','maybe')`), 'check');
  ok((await as(B, `select count(*)::int n from public.test_scores where id=$1`, [p.id])).rows[0].n === 0, 'B can see A planned test');
  ok((await as(B, `update public.test_scores set status='taken' where id=$1`, [p.id])).affectedRows === 0, 'B could edit A test');
});

await test('030: essay deadline follows its application deadline, cannot be typed, RLS kept', async () => {
  const app = (await as(A, `insert into public.applications(school_id, round, program) values ($1,'Round 1','Essay test MSc') returning id`, [schoolA])).rows[0].id;
  const e = (await as(A, `insert into public.essays(application_id,title,deadline) values ($1,'Why us','2030-01-01') returning id, deadline`, [app])).rows[0];
  ok(e.deadline === null, 'no app deadline yet, so typed date is ignored');
  await as(A, `insert into public.deadlines(application_id, due_at, is_primary) values ($1,'2027-01-05T23:59:00Z',true)`, [app]);
  let d = (await as(A, `select deadline from public.essays where id=$1`, [e.id])).rows[0].deadline;
  ok(d && new Date(d).toISOString() === '2027-01-05T23:59:00.000Z', 'synced from application deadline');
  await as(A, `update public.deadlines set due_at='2027-02-01T23:59:00Z' where application_id=$1`, [app]);
  d = (await as(A, `select deadline from public.essays where id=$1`, [e.id])).rows[0].deadline;
  ok(new Date(d).toISOString() === '2027-02-01T23:59:00.000Z', 'follows a moved deadline');
  await as(A, `update public.essays set deadline='2031-01-01' where id=$1`, [e.id]);
  d = (await as(A, `select deadline from public.essays where id=$1`, [e.id])).rows[0].deadline;
  ok(new Date(d).toISOString() === '2027-02-01T23:59:00.000Z', 'manual edits are overwritten');
  const free = (await as(A, `insert into public.essays(title,deadline) values ('Unlinked','2030-01-01') returning deadline`)).rows[0].deadline;
  ok(free !== null, 'unlinked essays keep their value');
  const b = await as(B, `select count(*)::int n from public.essays where id=$1`, [e.id]); ok(b.rows[0].n === 0, 'B cannot see A essay');
});

await test('031: Oxford MBA has six dated stages and its text deadlines read the same', async () => {
  const r = (await db.query(`select decision_dates, data->'deadlines'->>'value' as txt from public.program_requirements where school_name='Oxford Saïd' and program_name='Oxford MBA'`)).rows[0];
  ok(r, 'Oxford MBA row missing');
  const rounds = r.decision_dates.rounds;
  ok(rounds.length === 6, 'rounds: ' + rounds.length);
  ok(rounds[0].deadline === '2026-09-02' && rounds[3].deadline === '2027-01-06' && rounds[5].deadline === '2027-04-30', 'deadlines wrong');
  ok(rounds.every((x) => x.decision_date > x.deadline), 'a decision comes before its deadline');
  ok(/Stage 4: Jan 6, 2027/.test(r.txt), 'text missing stage 4');
});
await test('032: cut-off essay titles are rebuilt from the saved prompt, others untouched', async () => {
  const mk = async (title, prompt) => (await as(A, `insert into public.essays(title,prompt) values ($1,$2) returning id`, [title, prompt])).rows[0].id;
  const a = await mk('Essay 4: Essay 3: why Columbia Business School is...', 'Essay 3: why Columbia Business School is right for you. Be specific.\n\nLimit: 250 words');
  const b = await mk('Essay 1: What matters most to...', 'What matters most to you, and why?\n\nLimit: up to 650 words');
  const c = await mk('My own title', 'Some prompt text here.');
  await db.query(readFileSync(new URL('../supabase/migrations/032_full_essay_titles.sql', import.meta.url), 'utf8'));
  const t = async (id) => (await db.query(`select title from public.essays where id=$1`, [id])).rows[0].title;
  ok((await t(a)) === 'Essay 4: why Columbia Business School is right for you.', 'a: ' + (await t(a)));
  ok((await t(b)) === 'Essay 1: What matters most to you, and why?', 'b: ' + (await t(b)));
  ok((await t(c)) === 'My own title', 'c changed');
});

await test('033: HBS essays added to linked applications once, titles and checklist names repaired', async () => {
  const hbsProg = (await db.query(`select id from public.program_requirements where school_name='Harvard Business School' and program_name='MBA (Class of 2029)'`)).rows[0].id;
  const sch = (await as(A, `insert into public.schools(name) values ('Harvard Business School') returning id`)).rows[0].id;
  const app = (await as(A, `insert into public.applications(school_id, round, program_requirement_id) values ($1,'Round 2',$2) returning id`, [sch, hbsProg])).rows[0].id;
  await as(A, `delete from public.application_requirements where application_id=$1`, [app]); // like a program checklist, which replaces the starter one
  await as(A, `insert into public.application_requirements(application_id,name,category,sort_order) values ($1,'GMAT/GRE','tests',1),($1,'English proficiency','tests',2),($1,'Resume','other',3)`, [app]);
  const ms = (await as(A, `insert into public.essays(title,prompt) values ('Essay 3: How will you enhance the MSx community?', 'How will you enhance the MSx community? (joint MBA/MSx applicants only)\n\nLimit: 350 words') returning id`)).rows[0].id;
  const cut = (await as(A, `insert into public.essays(title,prompt) values ('Essay 2: Essay 1: career goals over the next...', 'Essay 1: career goals over the next three to five years.\n\nLimit: 500 words') returning id`)).rows[0].id;
  const appB = (await as(A, `insert into public.applications(school_id, round) values ($1,'Round 1') returning id`, [sch])).rows[0].id;
  await as(A, `insert into public.application_requirements(application_id,name,category,essay_id) values ($1,'Essay 2: Essay 1: career goals over the next...','essays',$2)`, [appB, cut]);
  const sql = readFileSync(new URL('../supabase/migrations/033_hbs_essays_and_titles.sql', import.meta.url), 'utf8');
  await db.exec(sql); await db.exec(sql); // twice: must not duplicate
  const reqs = (await db.query(`select name, category, sort_order, essay_id, mandatory from public.application_requirements where application_id=$1 order by sort_order`, [app])).rows;
  const es = reqs.filter((r) => r.category === 'essays');
  ok(es.length === 4, 'essay items: ' + es.length + ' ' + JSON.stringify(reqs.map((r) => [r.name, r.category])));
  ok(es.every((r) => r.essay_id) && es[0].name.startsWith('Essay 1: Business-minded'), 'names: ' + es.map((r) => r.name).join(' / '));
  ok(reqs.map((r) => r.name).join('|').startsWith('GMAT/GRE|English proficiency|Essay 1') && reqs[reqs.length - 1].name === 'Resume', 'order: ' + reqs.map((r) => r.name).join('|'));
  const words = (await db.query(`select word_limit, user_id, deadline from public.essays where application_id=$1 order by title`, [app])).rows;
  ok(words.length === 4 && words.every((w) => w.user_id === A), 'essays owned by the student');
  ok(words.map((w) => w.word_limit).join(',') === '300,250,250,', 'limits: ' + words.map((w) => w.word_limit).join(','));
  const t = async (id) => (await db.query(`select title from public.essays where id=$1`, [id])).rows[0].title;
  ok((await t(ms)) === 'Essay 3: How will you enhance the MSx community? (joint MBA/MSx applicants only)', 'msx: ' + (await t(ms)));
  ok((await t(cut)) === 'Essay 2: career goals over the next three to five years.', 'cut: ' + (await t(cut)));
  const rn = (await db.query(`select name from public.application_requirements where essay_id=$1`, [cut])).rows[0].name;
  ok(rn === 'Essay 2: career goals over the next three to five years.', 'req name: ' + rn);
});

await test('034: HBS fee, noon deadlines and split resume/transcript notes', async () => {
  const hbsProg = (await db.query(`select id from public.program_requirements where school_name='Harvard Business School' and program_name='MBA (Class of 2029)'`)).rows[0].id;
  const sch = (await as(A, `insert into public.schools(name) values ('HBS 034') returning id`)).rows[0].id;
  const app = (await as(A, `insert into public.applications(school_id, round, program_requirement_id) values ($1,'Round 2 034',$2) returning id`, [sch, hbsProg])).rows[0].id;
  await as(A, `delete from public.application_requirements where application_id=$1`, [app]);
  const full = "Resume/CV in simple business format; transcripts from every institution (unofficial accepted at application); describe three most recent jobs; up to 3 awards and 3 activities. Interview by invitation.";
  await as(A, `insert into public.application_requirements(application_id,name,category,notes) values ($1,'Resume','resume',$2),($1,'Academic transcripts','academics',$3),($1,'Application fee','other','We could not find this on the school''s official pages yet.')`, [app, full + '\nSource: https://x.test', full + '\nGood to know: hi\nSource: https://x.test']);
  await as(A, `insert into public.deadlines(application_id,name,kind,is_primary,timezone,due_at) values ($1,'Submission deadline','submission',true,'America/New_York','2027-01-06 04:59:00+00')`, [app]);
  const sql = readFileSync(new URL('../supabase/migrations/034_trust_fixes.sql', import.meta.url), 'utf8');
  await db.exec(sql); await db.exec(sql);
  const r = Object.fromEntries((await db.query(`select name, notes from public.application_requirements where application_id=$1`, [app])).rows.map((x) => [x.name, x.notes]));
  ok(r['Resume'] === 'Resume/CV in simple business format; describe three most recent jobs; up to 3 awards and 3 activities\nSource: https://x.test', 'resume: ' + r['Resume']);
  ok(r['Academic transcripts'] === 'transcripts from every institution (unofficial accepted at application)\nGood to know: hi\nSource: https://x.test', 'transcripts: ' + r['Academic transcripts']);
  ok(/^USD 250/.test(r['Application fee']), 'fee note: ' + r['Application fee']);
  const a = (await db.query(`select application_fee, fee_currency from public.applications where id=$1`, [app])).rows[0];
  ok(Number(a.application_fee) === 250 && a.fee_currency === 'USD', 'fee: ' + JSON.stringify(a));
  const d = (await db.query(`select to_char(due_at at time zone 'America/New_York','YYYY-MM-DD HH24:MI') as t from public.deadlines where application_id=$1`, [app])).rows[0].t;
  ok(d === '2027-01-05 12:00', 'deadline: ' + d);
});

await test('036: essay progress moves its checklist item', async () => {
  const sch = (await as(A, `insert into public.schools(name) values ('Sync 036') returning id`)).rows[0].id;
  const app = (await as(A, `insert into public.applications(school_id, round) values ($1,'R 036') returning id`, [sch])).rows[0].id;
  const e = (await as(A, `insert into public.essays(title, application_id) values ('Essay 1: x', $1) returning id`, [app])).rows[0].id;
  const r = (await as(A, `insert into public.application_requirements(application_id,name,category,essay_id) values ($1,'Essay 1: x','essays',$2) returning id`, [app, e])).rows[0].id;
  const st = async () => (await db.query(`select status from public.application_requirements where id=$1`, [r])).rows[0].status;
  ok((await st()) === 'not_started', 'start: ' + (await st()));
  await as(A, `update public.essays set draft='Some words' where id=$1`, [e]); ok((await st()) === 'in_progress', 'draft: ' + (await st()));
  await as(A, `update public.essays set status='approved' where id=$1`, [e]); ok((await st()) === 'complete', 'approved: ' + (await st()));
  await as(A, `update public.essays set status='revision' where id=$1`, [e]); ok((await st()) === 'in_progress', 'back: ' + (await st()));
  await as(A, `update public.application_requirements set status='waived' where id=$1`, [r]);
  await as(A, `update public.essays set status='submitted' where id=$1`, [e]); ok((await st()) === 'waived', 'waived kept: ' + (await st()));
});

await test('037: fee waiver added once to the fee item', async () => {
  const hbsProg = (await db.query(`select id from public.program_requirements where school_name='Harvard Business School' and program_name='MBA (Class of 2029)'`)).rows[0].id;
  const sch = (await as(A, `insert into public.schools(name) values ('HBS 037') returning id`)).rows[0].id;
  const app = (await as(A, `insert into public.applications(school_id, round, program_requirement_id) values ($1,'R 037',$2) returning id`, [sch, hbsProg])).rows[0].id;
  await as(A, `delete from public.application_requirements where application_id=$1`, [app]);
  await as(A, `insert into public.application_requirements(application_id,name,category,notes) values ($1,'Application fee','other','USD 250')`, [app]);
  const sql = readFileSync(new URL('../supabase/migrations/037_fee_waiver_on_fee_item.sql', import.meta.url), 'utf8');
  await db.exec(sql); await db.exec(sql);
  const n = (await db.query(`select notes from public.application_requirements where application_id=$1`, [app])).rows[0].notes;
  ok(/^USD 250\nFee waiver: Need-based/.test(n) && (n.match(/Fee waiver:/g) || []).length === 1, 'notes: ' + n);
});


await test('040: autosave keeps writing without creating a version; Save draft still does', async () => {
  const id = (await as(A, `insert into public.essays(title,draft) values ('Autosave test','v1') returning id`)).rows[0].id;
  const n = async () => (await as(A, 'select count(*)::int n from public.essay_versions where essay_id=$1', [id])).rows[0].n;
  const before = await n();
  await as(A, `update public.essays set autosave_text='v1 plus more', autosave_at=now() where id=$1`, [id]);
  await as(A, `update public.essays set autosave_text='v1 plus even more', autosave_at=now() where id=$1`, [id]);
  ok(await n() === before, 'autosave made a version');
  await as(A, `update public.essays set draft='v1 plus even more', autosave_text=null where id=$1`, [id]);
  ok(await n() === before + 1, 'save draft made one version');
  await rejects(as(B, `update public.essays set autosave_text='hack' where id=$1 returning id`, [id]).then((r) => { if (!r.rows.length) throw new Error('row-level security'); }), 'row-level security');
});

await test('041: essay prompts are complete (Yale official wording, Ross MBAn has no made-up essay)', async () => {
  const y = (await db.query(`select data->'essays'->'items'->0 as e from public.program_requirements where school_name='Yale SOM' and program_name like 'MBA (full-time%'`)).rows[0].e;
  ok(y.official === true && y.prompt.includes('most valuable thing you have gained') && y.prompt.includes('how has it shaped you as a person'), 'yale ' + y.prompt.slice(0, 80));
  ok(/Choose one/.test(y.instructions), 'yale instructions');
  const r = (await db.query(`select jsonb_array_length(data->'essays'->'items') n from public.program_requirements where school_name='Michigan Ross' and program_name='Master of Business Analytics (MBAn)'`)).rows[0].n;
  ok(r === 3, 'ross mban items ' + r);
  const c = (await db.query(`select data->'essays'->'items'->2->>'instructions' i from public.program_requirements where school_name='Columbia Business School' and program_name like 'Full-Time MBA (August%'`)).rows[0].i;
  ok(c.includes('Mitigating Bias and Prejudice'), 'cbs skills');
  const left = (await db.query(`select count(*)::int n from public.program_requirements where data::text ilike '%paraphrased%' and school_name in ('Kellogg','MIT Sloan','UCLA Anderson')`)).rows[0].n;
  ok(left === 0, 'paraphrase notes left ' + left);
});

// 039: events. A is the organiser, B a student.
await db.exec(`insert into public.admins(user_id) values ('${A}') on conflict do nothing`);
let evOpen, evFull, evDraft, regB;
await test('039: organiser creates events; students see published ones only', async () => {
  const mk = async (slug, status, startOffset, cap) => (await as(A, `insert into public.events(slug,title_en,starts_at,ends_at,status,capacity) values ($1,'Talk',now()+($2||' hours')::interval,now()+($2||' hours')::interval+interval '1 hour',$3,$4) returning id`, [slug, String(startOffset), status, cap])).rows[0].id;
  evOpen = await mk('lpdp-101', 'published', 48, null); evFull = await mk('tiny-room', 'published', 48, 1); evDraft = await mk('secret-plan', 'draft', 48, null);
  await as(A, `insert into public.event_links(event_id, join_url, recording_url) values ($1,'https://zoom.us/j/1',null)`, [evOpen]);
  const seen = (await as(B, 'select slug from public.events order by slug')).rows.map((r) => r.slug).join(',');
  ok(seen === 'lpdp-101,tiny-room', 'B sees ' + seen);
  await rejects(as(B, `insert into public.events(slug,title_en,starts_at,ends_at) values ('hack','Hack',now(),now()+interval '1 hour')`), 'row-level security');
  ok((await as(B, 'select count(*)::int n from public.event_links')).rows[0].n === 0, 'B read event_links');
});
await test('039: under-18 sign-up needs a parent email; student cannot mark attended or self-consent', async () => {
  await rejects(as(B, `insert into public.event_registrations(event_id, full_name, age_band) values ($1,'Budi','under18')`, [evOpen]), 'check');
  regB = (await as(B, `insert into public.event_registrations(event_id, full_name, age_band, parent_email, attended) values ($1,'Budi Santoso','under18','ibu@example.com', true) returning id, attended, parent_token`, [evOpen])).rows[0];
  ok(regB.attended === false, 'attended forced false');
  await rejects(as(B, `update public.event_registrations set parent_consent_at=now() where id=$1`, [regB.id]), 'organisers');
  await rejects(as(B, `update public.event_registrations set attended=true where id=$1`, [regB.id]), 'organisers');
  ok((await as(A, 'select count(*)::int n from public.event_registrations')).rows[0].n === 1, 'organiser sees registrations');
});
await test('039: no sign-up for drafts or full events; seats counted', async () => {
  await rejects(as(B, `insert into public.event_registrations(event_id, full_name, age_band) values ($1,'Budi','18plus')`, [evDraft]), 'not open|row-level');
  await as(A, `insert into public.event_registrations(event_id, full_name, age_band) values ($1,'Octa','18plus')`, [evFull]);
  await rejects(as(B, `insert into public.event_registrations(event_id, full_name, age_band) values ($1,'Budi','18plus')`, [evFull]), 'full');
  ok((await as(B, 'select public.event_seats_taken($1) n', [evFull])).rows[0].n === 1, 'seats');
});
await test('039: join link only after parent consent and from 30 minutes before the start', async () => {
  let l = (await as(B, 'select * from public.event_links_for_me($1)', [evOpen])).rows[0];
  ok(l.needs_parent === true && l.join_url === null, 'needs parent first');
  const c = (await db.query('select * from public.confirm_parent_consent($1, $2)', [regB.parent_token, 'Ibu Sari'])).rows[0];
  ok(c.student_name === 'Budi' && c.already === false, 'consent ' + JSON.stringify(c));
  l = (await as(B, 'select * from public.event_links_for_me($1)', [evOpen])).rows[0];
  ok(l.needs_parent === false && l.join_url === null, 'too early still hidden');
  await db.exec(`update public.events set starts_at=now()-interval '5 minutes', ends_at=now()+interval '1 hour' where id='${evOpen}'`);
  l = (await as(B, 'select * from public.event_links_for_me($1)', [evOpen])).rows[0];
  ok(l.join_url === 'https://zoom.us/j/1', 'link shown when live');
});
await test('039: only organisers can list registrant emails', async () => {
  const rows = (await as(A, 'select * from public.event_registrant_emails($1)', [evOpen])).rows;
  ok(rows.length === 1 && rows[0].email === 'b@test.dev', 'emails ' + JSON.stringify(rows));
  await rejects(as(B, 'select * from public.event_registrant_emails($1)', [evOpen]), 'organisers only');
});
await test('039: feedback only from registered students, once the event has started', async () => {
  await as(B, `insert into public.event_feedback(event_id, stars, improve) values ($1, 5, 'More Q&A')`, [evOpen]);
  await rejects(as(B, `insert into public.event_feedback(event_id, stars) values ($1, 4)`, [evFull]), 'row-level security');
  ok((await as(A, 'select count(*)::int n from public.event_feedback')).rows[0].n === 1, 'organiser reads feedback');
  ok((await as(B, `select count(*)::int n from public.event_feedback where user_id <> '${B}'`)).rows[0].n === 0, 'B sees only own');
});

console.table(results.map(([n, s, e]) => ({ test: n, result: s, detail: e || '' })));
const failed = results.filter((r) => r[1] === 'FAIL').length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
