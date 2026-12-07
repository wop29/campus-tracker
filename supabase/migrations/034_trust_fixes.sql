-- 034: data repairs from the Dec 7 product review. Idempotent: safe to run more than once.

-- 1) HBS application fee (it was missing). Source: HBS MBA Admissions contact page.
update public.program_requirements
set data = jsonb_set(data, '{application_fee}', jsonb_build_object(
  'value', 'USD 250, nonrefundable, paid by credit card only. 2+2 deferred applicants pay USD 100. Active duty military applicants pay no fee, and a need-based fee waiver can be requested after you start the application.',
  'source_url', 'https://apply.hbs.edu/register/ContactMBAAdmissions'))
where school_name = 'Harvard Business School' and program_name = 'MBA (Class of 2029)';

update public.applications a set application_fee = 250, fee_currency = 'USD'
from public.program_requirements pr
where pr.id = a.program_requirement_id and pr.school_name = 'Harvard Business School' and pr.program_name = 'MBA (Class of 2029)'
  and a.application_fee is null;

update public.application_requirements r
set notes = 'USD 250, nonrefundable, paid by credit card only. 2+2 deferred applicants pay USD 100. Active duty military applicants pay no fee, and a need-based fee waiver can be requested after you start the application.' || E'\nSource: https://apply.hbs.edu/register/ContactMBAAdmissions'
from public.applications a join public.program_requirements pr on pr.id = a.program_requirement_id
where r.application_id = a.id and r.name = 'Application fee'
  and pr.school_name = 'Harvard Business School' and pr.program_name = 'MBA (Class of 2029)'
  and (r.notes is null or r.notes ilike '%could not find%' or r.notes ilike '%not found%');

-- 2) Deadlines the school sets at noon (for example "12:00 PM ET") were saved at 11:59 PM. Move them to 12:00 the same day,
--    only for a primary deadline still at 23:59 whose program text names noon.
update public.deadlines d
set due_at = (((d.due_at at time zone coalesce(d.timezone, 'America/New_York'))::date + time '12:00') at time zone coalesce(d.timezone, 'America/New_York'))
from public.applications a join public.program_requirements pr on pr.id = a.program_requirement_id
where d.application_id = a.id and d.is_primary
  and (d.due_at at time zone coalesce(d.timezone, 'America/New_York'))::time = time '23:59'
  and (pr.data->'deadlines'->>'value') ~* '(12:00\s*(pm|p\.m\.)|\mnoon\M)';

-- 3) Resume and transcript items both showed the whole "other requirements" text. Each now keeps only its own points.
create or replace function pg_temp.pick_points(t text, re text) returns text language sql immutable as $$
  select nullif(string_agg(trim(regexp_replace(p, '\.$', '')), '; ' order by n), '')
  from regexp_split_to_table(t, ';\s+|\.\s+(?=[A-Z])') with ordinality as x(p, n)
  where p ~* re
$$;
update public.application_requirements r
set notes = coalesce(pg_temp.pick_points(split_part(r.notes, E'\n', 1),
      case when r.category = 'resume' then '\m(resume|résumé|cv|curriculum vitae|jobs?|employ\w*|work (experience|history)|activit\w*|awards?|extracurricular\w*|leadership)\M'
           else '\m(transcripts?|degrees?|bachelor\w*|diploma|gpa|grades?|academic record|credential\w*|marksheets?|wes|ielts|toefl)\M' end),
      split_part(r.notes, E'\n', 1))
    || coalesce(nullif(substr(r.notes, length(split_part(r.notes, E'\n', 1)) + 1), ''), '')
where r.category in ('resume', 'academics') and r.name in ('Resume', 'Academic transcripts')
  and split_part(r.notes, E'\n', 1) ~* '\m(resume|cv)\M' and split_part(r.notes, E'\n', 1) ~* '\mtranscripts?\M'
  and split_part(r.notes, E'\n', 1) ~ ';';

-- 4) Which essay version went to the school: one version per essay can be marked as the one submitted.
alter table public.essay_versions add column if not exists submitted_at timestamptz;
create unique index if not exists essay_versions_one_submitted on public.essay_versions (essay_id) where submitted_at is not null;
