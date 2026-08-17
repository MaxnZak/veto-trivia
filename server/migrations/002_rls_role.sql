-- ============================================================
--  Make row level security actually apply.
--
--  001 enabled and forced RLS on every table and it did nothing, because
--  Railway connects you as `postgres`, which is a superuser with
--  rolbypassrls. A superuser bypasses row level security unconditionally
--  — FORCE raises the bar for a table's *owner*, not for a superuser —
--  so every policy was decorative and each practice could read all the
--  others' CPD records.
--
--  Rather than manage a second set of database credentials, the app keeps
--  connecting as postgres and drops to this unprivileged role for the
--  duration of each request transaction. See asProfile() in src/db.js.
-- ============================================================

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'veto_app') then
    -- NOLOGIN: nothing may connect as this role directly. It is only ever
    -- reached through SET LOCAL ROLE from a session that already
    -- authenticated as postgres.
    create role veto_app nologin;
  end if;
end $$;

grant usage on schema public to veto_app;
-- Exactly the tables 001 creates. `invites` is in the plan but not in the
-- schema yet; whichever migration adds it grants on it too.
grant select, insert, update, delete on
  practices, profiles, sessions, records, users, auth_sessions
  to veto_app;
grant execute on function current_profile_id() to veto_app;
grant execute on function current_practice_id() to veto_app;

-- The policies on `profiles` are self-referential: reading a profile
-- consults current_practice_id(), which reads profiles. As the owning
-- superuser that never mattered, because RLS was skipped. As veto_app it
-- is infinite recursion, so this has to run as its definer — postgres —
-- and see the whole table.
--
-- search_path is pinned because a SECURITY DEFINER function that resolves
-- `profiles` through a caller-controlled search_path is how this kind of
-- function turns into a privilege escalation.
create or replace function current_practice_id() returns uuid
language sql stable security definer set search_path = public as $$
  select practice_id from profiles where id = current_profile_id()
$$;
