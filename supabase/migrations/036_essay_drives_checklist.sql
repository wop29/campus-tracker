-- 036: an essay's own progress moves its checklist item, so students never update the same thing twice.
--   approved or submitted       -> item complete
--   has words, not yet approved -> item in progress (an item already complete goes back to in progress)
--   empty and not started       -> item left as it is
-- Waived items are never touched. Plain (security invoker) trigger, so RLS still applies. Idempotent.
create or replace function public.essay_sync_requirement() returns trigger language plpgsql set search_path = public as $$
declare target text;
begin
  if new.deleted_at is not null then return new; end if;
  if new.status in ('approved', 'submitted') then target := 'complete';
  elsif length(trim(coalesce(new.draft, ''))) > 0 or new.status not in ('not_started') then target := 'in_progress';
  else return new;
  end if;
  update public.application_requirements r set status = target
  where r.essay_id = new.id and r.status <> 'waived' and r.status is distinct from target;
  return new;
end $$;
drop trigger if exists essays_sync_requirement on public.essays;
create trigger essays_sync_requirement after insert or update of status, draft on public.essays
  for each row execute function public.essay_sync_requirement();

-- Backfill: bring existing checklist items in line with their essays.
update public.application_requirements r set status = case when e.status in ('approved', 'submitted') then 'complete' else 'in_progress' end
from public.essays e
where r.essay_id = e.id and e.deleted_at is null and r.status <> 'waived'
  and (e.status in ('approved', 'submitted') or length(trim(coalesce(e.draft, ''))) > 0 or e.status <> 'not_started')
  and r.status is distinct from case when e.status in ('approved', 'submitted') then 'complete' else 'in_progress' end;
