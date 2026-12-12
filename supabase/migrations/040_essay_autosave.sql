-- Essay autosave: the latest writing is kept on the essay itself, without creating a version.
-- Versions are still made only by "Save draft" (the version trigger fires on a change to `draft`, not these columns).
alter table public.essays add column if not exists autosave_text text check (autosave_text is null or length(autosave_text) <= 200000);
alter table public.essays add column if not exists autosave_at timestamptz;
