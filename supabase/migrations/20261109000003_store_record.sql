-- ============================================================
-- Store a record sent by sync, whoever ran the game (SPEC CPT-19, CPT-31).
--
-- A member who hosts a game sends every player's record, but may only read
-- their own. `insert ... on conflict do nothing` checks the new row against
-- the read policy too, so a member's push of a colleague's record failed.
-- This function does the insert on the server's behalf, after checking the
-- session belongs to the caller's practice. An existing record is left as
-- it is: records are immutable (CPD-31).
-- ============================================================

create function public.store_record(
  p_record_id text, p_session_id text, p_person_key text, p_content jsonb,
  p_confirmed_at timestamptz, p_reflection text, p_reflection_edited_at timestamptz
) returns void language plpgsql security definer set search_path = public as $$
begin
  if app_practice_id() is null then raise exception 'no practice' using errcode = '42501'; end if;
  -- The record id is the session id and a seat (CPD-21): it cannot point elsewhere.
  if p_record_id !~ ('^' || p_session_id || '-[0-9]{2}$') then raise exception 'record id does not match its session' using errcode = '22023'; end if;
  if not exists (select 1 from game_sessions where id = p_session_id and practice_id = app_practice_id()) then return; end if;
  insert into records (record_id, session_id, practice_id, person_key, content, confirmed_at, reflection, reflection_edited_at)
    values (p_record_id, p_session_id, app_practice_id(), p_person_key, p_content, p_confirmed_at, p_reflection, p_reflection_edited_at)
    on conflict (record_id) do nothing;
end $$;

revoke execute on function public.store_record(text, text, text, jsonb, timestamptz, text, timestamptz) from public;
grant execute on function public.store_record(text, text, text, jsonb, timestamptz, text, timestamptz) to vet_app;
