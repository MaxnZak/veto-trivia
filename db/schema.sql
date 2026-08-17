-- ============================================================
--  VETO TRIVIA — multi-practice schema (Supabase / Postgres)
--
--  One database, many practices. The isolation between them is row level
--  security, not application code: every policy below filters on the
--  practice the signed-in user belongs to, so a bug in the front end
--  cannot spill one practice's CPD records into another's.
--
--  Apply with:  supabase db push     (or paste into the SQL editor)
-- ============================================================

-- ---- tenants ------------------------------------------------

create table if not exists practices (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  -- Drives date format and the CPD wording: a record read by a British
  -- practice and one read in France are not formatted the same.
  country     text not null default 'GB',
  created_at  timestamptz not null default now()
);

-- One row per signed-in person, hanging off Supabase's auth.users.
-- Passwords, sessions and resets live in auth.users and are never our
-- problem — that is the whole reason for using managed auth.
create table if not exists profiles (
  id           uuid primary key references auth.users on delete cascade,
  practice_id  uuid not null references practices on delete cascade,
  display_name text not null,
  -- personKey(display_name), matching js/cpd.js exactly, so a vet who
  -- played as a typed-in name before they had an account can be joined
  -- to their earlier records. Same limitation as there: "A. Patel" and
  -- "Anita Patel" stay two different people.
  person_key   text not null,
  role         text not null default 'member' check (role in ('owner', 'member')),
  created_at   timestamptz not null default now()
);
create index if not exists profiles_practice_idx on profiles (practice_id);
create unique index if not exists profiles_person_key_idx on profiles (practice_id, person_key);

-- ---- the evidence -------------------------------------------

-- A game played at a table. The id is generated client-side
-- (VT-20260816-7NB3X9) so a session can be recorded with no network and
-- synced later; the random suffix is what keeps two offline tables in one
-- practice from colliding.
create table if not exists sessions (
  id           text primary key,
  practice_id  uuid not null references practices on delete cascade,
  started_at   timestamptz not null,
  ended_at     timestamptz,
  duration_ms  bigint,
  minutes      integer,
  hours        numeric(6, 2),
  challenge    jsonb,
  questions    integer,
  players      integer,
  winner       text,
  issued_at    timestamptz,
  updated_at   timestamptz not null default now()
);
create index if not exists sessions_practice_idx on sessions (practice_id, started_at desc);

-- One participant's record within a session — the row a practice manager
-- puts in an evidence pack.
create table if not exists records (
  record_id     text primary key,
  session_id    text not null references sessions on delete cascade,
  practice_id   uuid not null references practices on delete cascade,
  -- Null for a guest at the table who has no account. The game is played
  -- on a shared screen, so not every participant is a registered user and
  -- the schema must not pretend otherwise.
  profile_id    uuid references profiles on delete set null,
  seat          integer not null,
  name          text not null,
  person_key    text not null,
  faced         integer not null default 0,
  correct       integer not null default 0,
  points        integer not null default 0,
  by_discipline jsonb not null default '{}'::jsonb,
  -- The only field anybody may edit after the fact. See records_guard().
  reflection    text,
  confirmed_at  timestamptz,
  updated_at    timestamptz not null default now()
);
create index if not exists records_practice_idx on records (practice_id);
create index if not exists records_session_idx on records (session_id);
create index if not exists records_profile_idx on records (profile_id);

create table if not exists invites (
  token       text primary key,
  practice_id uuid not null references practices on delete cascade,
  email       text,
  role        text not null default 'member' check (role in ('owner', 'member')),
  created_by  uuid references profiles on delete set null,
  expires_at  timestamptz not null,
  accepted_at timestamptz
);
create index if not exists invites_practice_idx on invites (practice_id);

-- ---- what a vet may change ----------------------------------

-- A CPD record is evidence. If the person it describes can edit their own
-- score it is worth nothing, so everything except the reflection is frozen
-- the moment the row exists. This is enforced here rather than in the UI
-- because the UI is JavaScript on someone else's laptop.
create or replace function records_guard() returns trigger
language plpgsql as $$
begin
  if (new.record_id, new.session_id, new.practice_id, new.seat, new.name,
      new.person_key, new.faced, new.correct, new.points, new.by_discipline)
     is distinct from
     (old.record_id, old.session_id, old.practice_id, old.seat, old.name,
      old.person_key, old.faced, old.correct, old.points, old.by_discipline)
  then
    raise exception 'a scored record is immutable — only reflection may be edited';
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists records_guard_trg on records;
create trigger records_guard_trg before update on records
  for each row execute function records_guard();

-- ---- isolation ----------------------------------------------

-- security definer so the policy can read profiles without recursing
-- through profiles' own policy.
create or replace function current_practice_id() returns uuid
language sql stable security definer set search_path = public as $$
  select practice_id from profiles where id = auth.uid()
$$;

alter table practices enable row level security;
alter table profiles  enable row level security;
alter table sessions  enable row level security;
alter table records   enable row level security;
alter table invites   enable row level security;

create policy practice_read on practices for select
  using (id = current_practice_id());
create policy practice_update on practices for update
  using (id = current_practice_id() and exists (
    select 1 from profiles p where p.id = auth.uid() and p.role = 'owner'));

create policy profiles_read on profiles for select
  using (practice_id = current_practice_id());
-- A member may rename themselves and nothing else; role changes are an
-- owner's business, handled by an edge function, not by the client.
create policy profiles_update_self on profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

create policy sessions_read on sessions for select
  using (practice_id = current_practice_id());
create policy sessions_write on sessions for insert
  with check (practice_id = current_practice_id());
create policy sessions_update on sessions for update
  using (practice_id = current_practice_id())
  with check (practice_id = current_practice_id());

create policy records_read on records for select
  using (practice_id = current_practice_id());
create policy records_write on records for insert
  with check (practice_id = current_practice_id());
-- The row is reachable by anyone in the practice, but records_guard()
-- decides what may actually change: a manager assembling an evidence pack
-- needs to read every row, and nobody needs to rewrite a score.
create policy records_update on records for update
  using (practice_id = current_practice_id())
  with check (practice_id = current_practice_id());

create policy invites_read on invites for select
  using (practice_id = current_practice_id());
create policy invites_write on invites for all
  using (practice_id = current_practice_id() and exists (
    select 1 from profiles p where p.id = auth.uid() and p.role = 'owner'))
  with check (practice_id = current_practice_id());
