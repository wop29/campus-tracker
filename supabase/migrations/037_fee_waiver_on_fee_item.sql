-- 037: show each school's fee waiver right on its "Application fee" checklist item, where the student is about to pay.
-- Appends one "Fee waiver:" line to items that do not have one yet. Idempotent.
update public.application_requirements r
set notes = coalesce(r.notes, '') || E'\nFee waiver: ' || left(pr.data->'fee_waiver'->>'value', 600)
from public.applications a join public.program_requirements pr on pr.id = a.program_requirement_id
where r.application_id = a.id and r.name = 'Application fee'
  and coalesce(pr.data->'fee_waiver'->>'value', '') <> ''
  and coalesce(r.notes, '') !~* 'fee waiver:';
