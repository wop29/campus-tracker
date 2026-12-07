-- 035: small cleanups after 034. Idempotent.
-- Yale SOM's essay lets you pick one of three prompts; say so in the title instead of cutting at "(2)".
update public.essays
set title = 'Essay 1: Choose one: your biggest commitment, your most meaningful community, or your most significant challenge'
where title = 'Essay 1: Choose one: (1) Describe the biggest commitment you have ever made. (2)'
   or title = 'Essay 1: Choose one: (1) Describe the biggest commitment...';
update public.application_requirements
set name = 'Essay 1: Choose one: your biggest commitment, your most meaningful community, or your most significant challenge'
where name = 'Essay 1: Choose one: (1) Describe the biggest commitment you have ever made. (2)'
   or name = 'Essay 1: Choose one: (1) Describe the biggest commitment...';
-- Research remarks such as "Minimum work experience not stated on pages read" do not belong in a student's checklist.
update public.application_requirements
set notes = regexp_replace(notes, ';\s*[^;\n]*\mnot stated on (the )?pages? read\M[^;\n]*', '', 'gi')
where notes ~* 'not stated on (the )?pages? read';
