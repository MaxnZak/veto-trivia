-- ============================================================
-- The Vet Rounds — initial schema (TECH-SPEC §5.3, §7).
--
-- Isolation is row level security, not route code (SPEC CPT-20..24).
-- The server connects with a privileged role and, inside every
-- transaction, sets `app.user_id` and drops to `vet_app`, a role with
-- no BYPASSRLS. Practice, role and person key are derived here from
-- the user id: a request cannot claim to belong to another practice.
-- ============================================================

-- ---- the application role -----------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'vet_app') then
    create role vet_app nologin noinherit nobypassrls;
  end if;
end $$;
grant usage on schema public to vet_app;
-- The server's login role must be allowed to SET ROLE vet_app. On Supabase that
-- role is `postgres`, which is not a superuser.
do $$
begin
  if not (select rolsuper from pg_roles where rolname = current_user) then
    execute format('grant vet_app to %I', current_user);
  end if;
end $$;

-- ---- practices and people -------------------------------------------
create table public.practices (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 1 and 120),
  country    text not null check (country ~ '^[A-Z]{2}$'),
  -- IANA zone; exports read dates on this clock (SPEC CPD-57).
  time_zone  text not null default 'UTC',
  created_at timestamptz not null default now()
);

create table public.memberships (
  user_id      uuid primary key references auth.users (id) on delete cascade, -- one practice per person (SPEC CPT-12)
  practice_id  uuid not null references public.practices (id) on delete cascade,
  role         text not null check (role in ('owner', 'member')),
  display_name text not null check (length(trim(display_name)) between 1 and 18),
  -- personKey(display_name), see packages/domain/src/player.ts
  person_key   text not null,
  created_at   timestamptz not null default now(),
  unique (practice_id, person_key)
);
create index memberships_practice_idx on public.memberships (practice_id);

-- Editors of the card bank (SPEC CPT-13). Written by the operator only.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- ---- who is asking: derived, never supplied --------------------------
create function public.app_user_id() returns uuid
  language sql stable as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

create function public.app_practice_id() returns uuid
  language sql stable security definer set search_path = public as $$
    select practice_id from memberships where user_id = app_user_id() $$;

create function public.app_role() returns text
  language sql stable security definer set search_path = public as $$
    select role from memberships where user_id = app_user_id() $$;

create function public.app_person_key() returns text
  language sql stable security definer set search_path = public as $$
    select person_key from memberships where user_id = app_user_id() $$;

create function public.app_is_admin() returns boolean
  language sql stable security definer set search_path = public as $$
    select exists (select 1 from admins where user_id = app_user_id()) $$;

-- First sign-in: create a practice and make the caller its owner, atomically (SPEC CPT-04).
create function public.create_practice(p_name text, p_country text, p_time_zone text, p_display_name text, p_person_key text)
  returns uuid language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
begin
  if app_user_id() is null then raise exception 'no user' using errcode = '28000'; end if;
  if exists (select 1 from memberships where user_id = app_user_id()) then
    raise exception 'already a member of a practice' using errcode = '23505';
  end if;
  insert into practices (name, country, time_zone) values (p_name, p_country, p_time_zone) returning id into new_id;
  insert into memberships (user_id, practice_id, role, display_name, person_key)
    values (app_user_id(), new_id, 'owner', p_display_name, p_person_key);
  return new_id;
end $$;

-- ---- the card bank (SPEC §6) -------------------------------------------
create table public.cards (
  id         text primary key,
  bank       text not null check (bank in ('full', 'demo')),
  status     text not null default 'published' check (status in ('draft', 'published', 'retired')),
  version    integer not null default 1,
  -- The whole card in the shape of packages/domain Card.
  content    jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---- CPD sessions and records (SPEC §7) ---------------------------------
create table public.game_sessions (
  id          text primary key check (id ~ '^VT-[0-9]{8}-[A-Z2-9]{6}$'),
  practice_id uuid not null references public.practices (id) on delete cascade,
  started_at  timestamptz not null,
  -- Session-level fields of packages/domain CpdSession, without records.
  content     jsonb not null,
  updated_at  timestamptz not null default now()
);
create index game_sessions_practice_idx on public.game_sessions (practice_id, started_at desc);

create table public.records (
  record_id            text primary key,
  session_id           text not null references public.game_sessions (id) on delete cascade,
  practice_id          uuid not null references public.practices (id) on delete cascade,
  person_key           text not null,
  -- Every block of the record, frozen at issue (fix for SPEC B1).
  content              jsonb not null,
  confirmed_at         timestamptz,
  reflection           text not null,
  reflection_edited_at timestamptz
);
create index records_session_idx on public.records (session_id);
create index records_person_idx on public.records (practice_id, person_key);

-- A record is evidence: only the reflection may change, and only forward in time (SPEC CPD-31, CPD-42).
create function public.records_guard() returns trigger language plpgsql as $$
begin
  if (new.record_id, new.session_id, new.practice_id, new.person_key, new.content, new.confirmed_at)
     is distinct from
     (old.record_id, old.session_id, old.practice_id, old.person_key, old.content, old.confirmed_at) then
    raise exception 'a CPD record is immutable: only its reflection may be edited' using errcode = '42501';
  end if;
  if old.reflection_edited_at is not null
     and (new.reflection_edited_at is null or new.reflection_edited_at < old.reflection_edited_at) then
    return old; -- an older edit arriving late never overwrites a newer one
  end if;
  return new;
end $$;
create trigger records_guard before update on public.records for each row execute function public.records_guard();

-- ---- row level security ---------------------------------------------------
alter table public.practices     enable row level security;
alter table public.memberships   enable row level security;
alter table public.admins        enable row level security;
alter table public.cards         enable row level security;
alter table public.game_sessions enable row level security;
alter table public.records       enable row level security;
alter table public.practices     force row level security;
alter table public.memberships   force row level security;
alter table public.admins        force row level security;
alter table public.cards         force row level security;
alter table public.game_sessions force row level security;
alter table public.records       force row level security;

grant select on public.practices, public.memberships, public.cards to vet_app;
grant select, insert, update on public.game_sessions, public.records to vet_app;
grant execute on function public.app_user_id(), public.app_practice_id(), public.app_role(),
  public.app_person_key(), public.app_is_admin(),
  public.create_practice(text, text, text, text, text) to vet_app;

create policy practices_read on public.practices for select to vet_app using (id = app_practice_id());
create policy memberships_read on public.memberships for select to vet_app using (practice_id = app_practice_id());

-- The demo bank is public; the full bank needs a practice; drafts and retired cards are for admins.
create policy cards_read on public.cards for select to vet_app using (
  app_is_admin() or (status = 'published' and (bank = 'demo' or app_practice_id() is not null))
);

create policy sessions_read on public.game_sessions for select to vet_app using (practice_id = app_practice_id());
create policy sessions_write on public.game_sessions for insert to vet_app with check (practice_id = app_practice_id());
create policy sessions_update on public.game_sessions for update to vet_app
  using (practice_id = app_practice_id()) with check (practice_id = app_practice_id());

-- A member reads their own records; the owner reads the whole practice (SPEC CPT-19).
create policy records_read on public.records for select to vet_app using (
  practice_id = app_practice_id() and (app_role() = 'owner' or person_key = app_person_key())
);
create policy records_write on public.records for insert to vet_app with check (practice_id = app_practice_id());
create policy records_update on public.records for update to vet_app using (
  practice_id = app_practice_id() and (app_role() = 'owner' or person_key = app_person_key())
) with check (practice_id = app_practice_id());
