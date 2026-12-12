-- Events: free online sessions students sign up for through Campus Quest.
-- Public event pages read only published rows; join links and recordings sit in a separate table that only the
-- organisers can read, and students get them through functions that check registration, consent and timing.

create table public.admins (
  user_id uuid primary key references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
create policy admins_self_select on public.admins for select using (user_id = auth.uid());

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,59}$'),
  title_en text not null check (length(title_en) between 3 and 140),
  title_id text check (title_id is null or length(title_id) <= 140),
  summary_en text check (summary_en is null or length(summary_en) <= 400),
  summary_id text check (summary_id is null or length(summary_id) <= 400),
  description_en text check (description_en is null or length(description_en) <= 8000),
  description_id text check (description_id is null or length(description_id) <= 8000),
  speakers jsonb not null default '[]' check (jsonb_typeof(speakers) = 'array'),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'Asia/Jakarta',
  capacity int check (capacity is null or capacity > 0),
  audience text[] not null default '{}',
  cover_url text,
  status text not null default 'draft' check (status in ('draft', 'published', 'finished', 'cancelled')),
  feedback_open boolean not null default true,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index on public.events (starts_at);
create trigger trg_events_updated before update on public.events for each row execute function public.set_updated_at();
alter table public.events enable row level security;
-- Anyone, signed in or not, can read events that are out in the world; organisers see drafts too.
create policy events_public_read on public.events for select using (status in ('published', 'finished', 'cancelled') or public.is_admin());
create policy events_admin_write on public.events for all using (public.is_admin()) with check (public.is_admin());

-- Links that must not leak: only organisers read this table directly.
create table public.event_links (
  event_id uuid primary key references public.events(id) on delete cascade,
  join_url text check (join_url is null or join_url ~ '^https://'),
  recording_url text check (recording_url is null or recording_url ~ '^https://'),
  updated_at timestamptz not null default now()
);
create trigger trg_event_links_updated before update on public.event_links for each row execute function public.set_updated_at();
alter table public.event_links enable row level security;
create policy event_links_admin on public.event_links for all using (public.is_admin()) with check (public.is_admin());

create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 1 and 120),
  school text check (school is null or length(school) <= 160),
  level text check (level is null or level in ('sma', 's1', 's2', 'working', 'other')),
  city text check (city is null or length(city) <= 120),
  source text check (source is null or length(source) <= 80),
  age_band text not null check (age_band in ('under18', '18plus')),
  parent_email text check (parent_email is null or parent_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  parent_token uuid not null default gen_random_uuid(),
  parent_consent_at timestamptz,
  parent_consent_name text check (parent_consent_name is null or length(parent_consent_name) <= 120),
  consent_at timestamptz not null default now(),
  attended boolean not null default false,
  -- The start time the student signed up for, so a later change can be told to them once.
  seen_starts_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, user_id),
  check (age_band = '18plus' or parent_email is not null)
);
create index on public.event_registrations (event_id);
create unique index on public.event_registrations (parent_token);
create trigger trg_event_registrations_updated before update on public.event_registrations for each row execute function public.set_updated_at();
alter table public.event_registrations enable row level security;
create policy reg_owner_select on public.event_registrations for select using (user_id = auth.uid() or public.is_admin());
create policy reg_owner_insert on public.event_registrations for insert with check (user_id = auth.uid());
create policy reg_owner_update on public.event_registrations for update using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());

-- Students cannot mark themselves attended or confirm their own parent's consent; a new parent email needs a new yes.
create or replace function public.guard_registration() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  -- The parent's consent link sets this flag for its own update only, and may change nothing else.
  if tg_op = 'UPDATE' and current_setting('cq.parent_consent', true) = 'on' then
    if new.parent_consent_at is null or old.parent_consent_at is not null or new.attended is distinct from old.attended then raise exception 'Only organisers can change that'; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.attended := false; new.parent_consent_at := null; new.parent_token := gen_random_uuid(); new.consent_at := now();
    new.seen_starts_at := (select e.starts_at from public.events e where e.id = new.event_id);
    if not exists (select 1 from public.events e where e.id = new.event_id and e.status = 'published' and e.ends_at > now()) then
      raise exception 'This event is not open for sign-up';
    end if;
    if exists (select 1 from public.events e where e.id = new.event_id and e.capacity is not null
               and e.capacity <= (select count(*) from public.event_registrations r where r.event_id = e.id and r.cancelled_at is null)) then
      raise exception 'This event is full';
    end if;
    return new;
  end if;
  if new.attended is distinct from old.attended or new.parent_consent_at is distinct from old.parent_consent_at
     or new.parent_consent_name is distinct from old.parent_consent_name
     or new.parent_token is distinct from old.parent_token or new.event_id is distinct from old.event_id or new.user_id is distinct from old.user_id then
    raise exception 'Only organisers can change that';
  end if;
  if new.parent_email is distinct from old.parent_email then new.parent_consent_at := null; new.parent_token := gen_random_uuid(); end if;
  return new;
end $$;
create trigger trg_guard_registration before insert or update on public.event_registrations for each row execute function public.guard_registration();

create table public.event_feedback (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  most_useful text check (most_useful is null or length(most_useful) <= 2000),
  improve text check (improve is null or length(improve) <= 2000),
  next_topic text check (next_topic is null or length(next_topic) <= 500),
  recommend int check (recommend is null or recommend between 0 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, user_id)
);
create trigger trg_event_feedback_updated before update on public.event_feedback for each row execute function public.set_updated_at();
alter table public.event_feedback enable row level security;
create policy fb_owner_select on public.event_feedback for select using (user_id = auth.uid() or public.is_admin());
-- Feedback only from people who signed up, once the event has started, and editable for 7 days.
create policy fb_owner_insert on public.event_feedback for insert with check (
  user_id = auth.uid()
  and exists (select 1 from public.event_registrations r where r.event_id = event_feedback.event_id and r.user_id = auth.uid() and r.cancelled_at is null)
  and exists (select 1 from public.events e where e.id = event_feedback.event_id and e.starts_at <= now() and e.feedback_open)
);
create policy fb_owner_update on public.event_feedback for update using (user_id = auth.uid() and created_at > now() - interval '7 days') with check (user_id = auth.uid());

-- How many seats are taken, for the public page (students cannot read each other's registrations).
create or replace function public.event_seats_taken(p_event uuid) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.event_registrations r join public.events e on e.id = r.event_id
  where r.event_id = p_event and r.cancelled_at is null and e.status in ('published', 'finished')
$$;

-- The join link: registered students (with a parent's yes if under 18) from 30 minutes before the start until the end.
-- The recording: anyone signed in, once the organiser adds it.
create or replace function public.event_links_for_me(p_event uuid)
returns table (join_url text, join_opens_at timestamptz, recording_url text, needs_parent boolean)
language plpgsql stable security definer set search_path = public as $$
declare e public.events; r public.event_registrations; l public.event_links;
begin
  select * into e from public.events where id = p_event and (status in ('published', 'finished') or public.is_admin());
  if not found or auth.uid() is null then return; end if;
  select * into r from public.event_registrations where event_id = p_event and user_id = auth.uid() and cancelled_at is null;
  select * into l from public.event_links where event_id = p_event;
  join_opens_at := e.starts_at - interval '30 minutes';
  needs_parent := r.id is not null and r.age_band = 'under18' and r.parent_consent_at is null;
  if public.is_admin() or (r.id is not null and not needs_parent and now() between join_opens_at and e.ends_at) then join_url := l.join_url; end if;
  recording_url := l.recording_url;
  return next;
end $$;

-- The parent's one-tap yes, from the link in their email. Works signed out: the token is the proof.
create or replace function public.confirm_parent_consent(p_token uuid, p_parent_name text default null)
returns table (event_title text, student_name text, already boolean)
language plpgsql security definer set search_path = public as $$
declare r public.event_registrations;
begin
  select * into r from public.event_registrations where parent_token = p_token and cancelled_at is null;
  if not found then return; end if;
  already := r.parent_consent_at is not null;
  if not already then
    perform set_config('cq.parent_consent', 'on', true);
    update public.event_registrations set parent_consent_at = now(), parent_consent_name = nullif(left(btrim(coalesce(p_parent_name, '')), 120), '') where id = r.id;
    perform set_config('cq.parent_consent', 'off', true);
  end if;
  select e.title_en, split_part(r.full_name, ' ', 1) into event_title, student_name from public.events e where e.id = r.event_id;
  return next;
end $$;

-- Organisers see who signed up, with their sign-in email, for the registrations list and CSV.
create or replace function public.event_registrant_emails(p_event uuid) returns table (user_id uuid, email text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Organisers only'; end if;
  return query select r.user_id, u.email from public.event_registrations r join public.users u on u.id = r.user_id where r.event_id = p_event;
end $$;

do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('grant execute on function public.event_seats_taken(uuid) to %I', r);
      execute format('grant execute on function public.confirm_parent_consent(uuid, text) to %I', r);
      execute format('grant select on public.events to %I', r);
    end if;
  end loop;
end $$;

-- Organisers: the app owner's accounts. More can be added in the SQL editor with an insert like this one.
insert into public.admins (user_id)
select u.id from public.users u join auth.users au on au.id = u.id
where lower(au.email) in ('octavia.wenisah@gmail.com', 'wop7@cornell.edu')
on conflict do nothing;
