-- 038: fee items with no published fee say so plainly and point to the portal. Idempotent.
update public.application_requirements
set notes = regexp_replace(notes, '^We could not find this on the school''s official pages yet\. Check the program page before you submit\.',
  'Fee not published yet. Check the application portal, where the fee shows before you pay.')
where name = 'Application fee' and notes ~ '^We could not find this on the school''s official pages yet\.';
