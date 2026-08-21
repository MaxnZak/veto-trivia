-- ============================================================
--  THE VET ROUNDS — initial schema (Railway Postgres)
--
--  One database, many practices. Isolation between them is row level
--  security, not application code: a mistake in a route handler cannot
--  spill one practice's CPD records into another's.
--
--  The app sets `app.profile_id` at the start of every request
--  transaction (see src/db.js). Every policy below reads back from it.
--  Nothing else identifies the caller — there is no way to query as
--  "everyone" through the pooled connection.
-- ============================================================

create extension if not exists pgcrypto;

-- ---- identity -----------------------------------------------

create table if not exists users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  -- scrypt$N$r$p$salt$hash — see src/passwords.js. Never a plaintext
  -- password, never a reversible encryption.
  password_hash text not null,
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
);
-- Email is matched case-insensitively: nobody registers Max@ and max@ as
-- two vets and then wonders which one holds their records.
create unique index if not exists users_email_lower_idx on users (lower(email));

create table if not exists practices (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  -- Drives date format and CPD wording: a record read by a British
  -- practice and one read in France are not formatted the same.
  country    text not null default 'GB',
  created_at timestamptz not null default now()
);

create table if not exists profiles (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users on delete cascade,
  practice_id  uuid not null references practices on delete cascade,
  display_name text not null,
  -- personKey(display_name), matching js/cpd.js exactly, so a vet who
  -- played as a typed-in name before they had an account joins up with
  -- their earlier records. Same limitation as there: "A. Patel" and
  -- "Anita Patel" stay two different people.
  person_key   text not null,
  role         text not null default 'member' check (role in ('owner', 'member')),
  created_at   timestamptz not null default now(),
  -- One practice per person for now. A locum working across three
  -- practices needs more than this, and will need a real membership
  -- table when it comes up.
  unique (user_id)
);
create index if not exists profiles_practice_idx on profiles (practice_id);
create unique index if not exists profiles_person_key_idx on profiles (practice_id, person_key);

-- Login sessions. Named apart from the game's `sessions` table, which is
-- a different thing entirely.
create table if not exists auth_sessions (
  -- sha256 of the cookie token. Stealing a database dump must not hand
  -- anyone a working set of cookies.
  token_hash text primary key,
  user_id    uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  user_agent text
);
create index if not exists auth_sessions_user_idx on auth_sessions (user_id);
create index if not exists auth_sessions_expiry_idx on auth_sessions (expires_at);

-- ---- the evidence -------------------------------------------

-- A game played at a table. The id is generated client-side
-- (VT-20260816-7NB3X9) so a session can be recorded with no network and
-- synced later; the random suffix keeps two offline tables in one
-- practice from colliding.
create table if not exists sessions (
  id          text primary key,
  practice_id uuid not null references practices on delete cascade,
  started_at  timestamptz not null,
  ended_at    timestamptz,
  duration_ms bigint,
  minutes     integer,
  hours       numeric(6, 2),
  challenge   jsonb,
  questions   integer,
  players     integer,
  winner      text,
  issued_at   timestamptz,
  updated_at  timestamptz not null default now()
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

-- ---- what a vet may change ----------------------------------

-- A CPD record is evidence. If the person it describes can edit their own
-- score it is worth nothing, so everything except the reflection freezes
-- the moment the row exists. Enforced here rather than in a route handler
-- because the caller is JavaScript on someone else's laptop.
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

create or replace function current_profile_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.profile_id', true), '')::uuid
$$;

create or replace function current_practice_id() returns uuid
language sql stable as $$
  select practice_id from profiles where id = current_profile_id()
$$;

alter table practices enable row level security;
alter table profiles  enable row level security;
alter table sessions  enable row level security;
alter table records   enable row level security;

-- Railway hands you one database user, and it owns these tables. A table
-- owner bypasses its own policies unless FORCE is set — without these
-- four lines every policy above is decorative.
alter table practices force row level security;
alter table profiles  force row level security;
alter table sessions  force row level security;
alter table records   force row level security;

drop policy if exists practice_read on practices;
create policy practice_read on practices for select
  using (id = current_practice_id());

drop policy if exists profiles_read on profiles;
create policy profiles_read on profiles for select
  using (practice_id = current_practice_id());
-- A member may rename themselves and nothing else. Role changes are an
-- owner's business and go through a route that checks it explicitly.
drop policy if exists profiles_update_self on profiles;
create policy profiles_update_self on profiles for update
  using (id = current_profile_id()) with check (id = current_profile_id());

drop policy if exists sessions_read on sessions;
create policy sessions_read on sessions for select
  using (practice_id = current_practice_id());
drop policy if exists sessions_write on sessions;
create policy sessions_write on sessions for insert
  with check (practice_id = current_practice_id());
drop policy if exists sessions_update on sessions;
create policy sessions_update on sessions for update
  using (practice_id = current_practice_id())
  with check (practice_id = current_practice_id());

drop policy if exists records_read on records;
create policy records_read on records for select
  using (practice_id = current_practice_id());
drop policy if exists records_write on records;
create policy records_write on records for insert
  with check (practice_id = current_practice_id());
-- Reachable by anyone in the practice — a manager assembling an evidence
-- pack needs to read and annotate every row — but records_guard() decides
-- what may actually change, and a score is not on the list.
drop policy if exists records_update on records;
create policy records_update on records for update
  using (practice_id = current_practice_id())
  with check (practice_id = current_practice_id());
