-- Essay titles that were cut off with "..." (or numbered twice) are rebuilt from the saved prompt.
-- Only titles that look generated ("Essay N: ... ...") are touched, and only when a prompt is saved.
update public.essays e
set title = left(
  'Essay ' || substring(e.title from '^Essay\s+(\d+):') || ': ' ||
  regexp_replace(
    coalesce(substring(clean.p from '^(.+?[.?!])(\s|$)'), clean.p),
    '[\s,;:-]+$', ''),
  200)
from (
  select id, regexp_replace(regexp_replace(split_part(prompt, E'\n\nLimit:', 1), '\s+', ' ', 'g'), '^(Essay\s*\d+\s*[:.)-]\s*)+', '', 'i') as p
  from public.essays where prompt is not null
) clean
where clean.id = e.id
  and e.title ~ '^Essay\s+\d+: .*\.\.\.$'
  and length(clean.p) > 0
  and length(clean.p) <= 140;
