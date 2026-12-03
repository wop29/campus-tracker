-- 033: HBS MBA (Class of 2029) essays, added to existing HBS applications, plus a repair of cut-off essay titles
-- and the checklist items that mirror them. Idempotent: safe to run more than once.

-- 1) HBS essay prompts for 2026-27. HBS's own page keeps them in collapsed sections; the wording below is the same
--    in several admissions guides, which also report the set is unchanged from last year. Check the HBS portal before submitting.
update public.program_requirements
set data = jsonb_set(data, '{essays}', jsonb_build_object(
  'items', jsonb_build_array(
    jsonb_build_object('prompt', 'Business-minded: Please reflect on how your choices have influenced your career path and aspirations.', 'limit', '300 words', 'required', true),
    jsonb_build_object('prompt', 'Leadership-focused: What experiences have shaped how you invest in others and how you lead?', 'limit', '250 words', 'required', true),
    jsonb_build_object('prompt', 'Growth-oriented: Curiosity can be seen in many ways. Please share an example of how you have demonstrated curiosity and how that has influenced your growth.', 'limit', '250 words', 'required', true),
    jsonb_build_object('prompt', 'Career goals (short answer): Briefly tell us more about your career aspirations.', 'limit', '500 characters', 'required', true)
  ),
  'note', 'Three essays plus a short career goals answer, for the Class of 2029 (2026-27). HBS shows the prompts in its application portal; confirm the wording there before you submit.',
  'source_url', 'https://www.hbs.edu/mba/admissions/application-process'
))
where school_name = 'Harvard Business School' and program_name = 'MBA (Class of 2029)';

-- Title rule shared by the repairs below (same as essayTitle in lib/programs.ts).
create or replace function pg_temp.essay_title(n int, prompt text) returns text language plpgsql immutable as $$
declare p text; s text; rest text; note text;
begin
  p := regexp_replace(regexp_replace(trim(split_part(coalesce(prompt, ''), E'\n\nLimit:', 1)), '\s+', ' ', 'g'), '^(essay\s*\d+\s*[:.)-]\s*)+', '', 'i');
  s := substring(p from '^(.+?[.?!])(?:\s|$)');
  if s is not null and length(s) >= 12 then
    rest := ltrim(substr(p, length(s) + 1));
    note := substring(rest from '^(\([^()]{1,60}\))');
    if note is not null and note !~* '^\(essay\M' then s := s || ' ' || note; end if;
    p := s;
  end if;
  p := regexp_replace(p, '[\s,;:-]+$', '');
  if length(p) > 140 then p := regexp_replace(regexp_replace(left(p, 140), '\s+\S*$', ''), '[\s,.;:!?-]+$', '') || '...'; end if;
  return 'Essay ' || n || ': ' || p;
end $$;

-- 2) Add the essays to HBS applications linked to that program that have no essay items yet.
do $$
declare
  app record; it record; base int; new_essay uuid; src text := 'https://www.hbs.edu/mba/admissions/application-process';
  items jsonb;
begin
  select data->'essays'->'items' into items from public.program_requirements
  where school_name = 'Harvard Business School' and program_name = 'MBA (Class of 2029)';
  if items is null then return; end if;
  for app in
    select a.id, a.user_id, a.school_id from public.applications a
    join public.program_requirements pr on pr.id = a.program_requirement_id
    where pr.school_name = 'Harvard Business School' and pr.program_name = 'MBA (Class of 2029)' and a.deleted_at is null
      and not exists (select 1 from public.application_requirements r where r.application_id = a.id and r.category = 'essays')
  loop
    -- Essays go right after the tests and English items, like a fresh checklist.
    select coalesce(max(sort_order), 0) into base from public.application_requirements
    where application_id = app.id and (category = 'tests' or name = 'English proficiency');
    update public.application_requirements set sort_order = sort_order + jsonb_array_length(items)
    where application_id = app.id and sort_order > base;
    for it in select value as v, ordinality as n from jsonb_array_elements(items) with ordinality loop
      insert into public.essays (user_id, application_id, school_id, title, prompt, word_limit)
      values (app.user_id, app.id, app.school_id, pg_temp.essay_title(it.n::int, it.v->>'prompt'),
        (it.v->>'prompt') || E'\n\nLimit: ' || (it.v->>'limit'),
        nullif(substring(it.v->>'limit' from '^(\d+)\s*words'), '')::int)
      returning id into new_essay;
      insert into public.application_requirements (user_id, application_id, name, category, mandatory, notes, sort_order, is_default, essay_id)
      values (app.user_id, app.id, pg_temp.essay_title(it.n::int, it.v->>'prompt'), 'essays', (it.v->>'required')::boolean,
        (it.v->>'prompt') || E'\nLimit: ' || (it.v->>'limit') || E'\nSource: ' || src, base + it.n::int, false, new_essay);
    end loop;
  end loop;
end $$;

-- 3) Generated essay titles that were cut off, numbered twice, or missing a "who it is for" note are rebuilt from the prompt.
--    Titles a student typed themselves (not of the form "Essay N: ...") are left alone.
update public.essays e
set title = pg_temp.essay_title(substring(e.title from '^Essay\s+(\d+):')::int, e.prompt)
where e.prompt is not null and e.deleted_at is null
  and e.title ~ '^Essay\s+\d+: '
  and (e.title ~ '\.\.\.$' or e.title ~ '^Essay\s+\d+: Essay\s+\d+' or e.title = regexp_replace(pg_temp.essay_title(substring(e.title from '^Essay\s+(\d+):')::int, e.prompt), '\s\([^()]*\)$', ''))
  and e.title <> pg_temp.essay_title(substring(e.title from '^Essay\s+(\d+):')::int, e.prompt);

-- 4) Checklist items linked to an essay carry the essay's title (they were cut off separately).
update public.application_requirements r
set name = left(e.title, 200)
from public.essays e
where r.essay_id = e.id and r.category = 'essays' and r.name ~ '^Essay\s+\d+: ' and r.name <> left(e.title, 200);

-- 5) HBS essay 3 opens with a scene-setting sentence, so the generated title missed the question. Give it a clear one.
update public.essays set title = 'Essay 3: Growth-oriented: an example of your curiosity and how it influenced your growth'
where title = 'Essay 3: Growth-oriented: Curiosity can be seen in many ways.';
update public.application_requirements set name = 'Essay 3: Growth-oriented: an example of your curiosity and how it influenced your growth'
where name = 'Essay 3: Growth-oriented: Curiosity can be seen in many ways.';
