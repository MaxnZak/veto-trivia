-- Data rights and retention (docs/spec/RGPD.md §4, §5, §8; SPEC CPT-41, CPT-42).
--
-- * A person deletes their account: the Google identity and the membership
--   go; the records stay with the practice under the name typed at the table,
--   exactly as when an owner removes a member.
-- * An owner closes the practice: it is deleted 30 days later, with every
--   session, record and invitation, unless the owner reopens it meanwhile.
-- * purge_expired() applies the retention periods; the server runs it daily.

alter table public.practices add column deletion_due_at timestamptz;

-- ---- closing and reopening a practice (owner only) ----------------------
create function public.close_practice() returns timestamptz
  language plpgsql security definer set search_path = public as $$
declare due timestamptz;
begin
  if app_role() is distinct from 'owner' then raise exception 'owner only' using errcode = '42501'; end if;
  update practices set deletion_due_at = coalesce(deletion_due_at, now() + interval '30 days')
   where id = app_practice_id() returning deletion_due_at into due;
  return due;
end $$;

create function public.reopen_practice() returns void
  language plpgsql security definer set search_path = public as $$
begin
  if app_role() is distinct from 'owner' then raise exception 'owner only' using errcode = '42501'; end if;
  update practices set deletion_due_at = null where id = app_practice_id();
end $$;

-- ---- deleting one's own account ------------------------------------------
-- Returns 'deleted', or 'close_practice_first' for an owner whose practice is
-- still open: the practice would otherwise be left without anyone to run it.
create function public.delete_my_account() returns text
  language plpgsql security definer set search_path = public, auth as $$
declare me uuid := app_user_id();
begin
  if me is null then raise exception 'no caller' using errcode = '42501'; end if;
  if app_role() = 'owner' and (select deletion_due_at from practices where id = app_practice_id()) is null then
    return 'close_practice_first';
  end if;
  -- Cascades to memberships and admins; reports and invitations keep no link (on delete set null).
  delete from auth.users where id = me;
  return 'deleted';
end $$;

revoke execute on function public.close_practice(), public.reopen_practice(), public.delete_my_account() from public;
grant execute on function public.close_practice(), public.reopen_practice(), public.delete_my_account() to vet_app;

-- ---- retention ----------------------------------------------------------
-- Run by the server's own login role, never by vet_app.
create function public.purge_expired() returns jsonb
  language plpgsql security definer set search_path = public as $$
declare practices_n int; invitations_n int; reports_n int; records_n int; sessions_n int;
begin
  delete from practices where deletion_due_at < now();
  get diagnostics practices_n = row_count;
  delete from invitations where expires_at < now() - interval '90 days';
  get diagnostics invitations_n = row_count;
  -- Handled reports keep what was wrong with the card, not who said so.
  update card_reports set reporter_name = null, practice_name = null, reporter_id = null
   where handled_at < now() - interval '2 years' and (reporter_name is not null or practice_name is not null or reporter_id is not null);
  get diagnostics reports_n = row_count;
  -- Records are kept six years after their session (RGPD.md R4).
  delete from records r using game_sessions s
   where r.session_id = s.id and s.started_at < now() - interval '6 years';
  get diagnostics records_n = row_count;
  delete from game_sessions s where s.started_at < now() - interval '6 years'
     and not exists (select 1 from records r where r.session_id = s.id);
  get diagnostics sessions_n = row_count;
  return jsonb_build_object('practices', practices_n, 'invitations', invitations_n, 'reports', reports_n, 'records', records_n, 'sessions', sessions_n);
end $$;

revoke execute on function public.purge_expired() from public;
