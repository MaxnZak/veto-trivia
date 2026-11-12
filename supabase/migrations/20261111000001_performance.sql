-- ============================================================
-- Performance pass. No rule changes: the same people see and write the same rows.
--
-- * Policies call the app_* helpers once per query, not once per row:
--   wrapped in (select …), Postgres evaluates them as an init plan.
-- * Records carry when the server last changed them, so a sync returns only
--   what changed since the device's last one (TECH-SPEC §9).
-- * Reports arrive in one call per batch.
-- * Retention: an index for its date scan, one run at a time, and the
--   stats batch ids are forgotten after 30 days.
-- * Foreign keys to auth.users get an index, so deleting an account does not scan.
-- ============================================================

-- ---- policies: helpers evaluated once per query ----------------------------
drop policy practices_read on public.practices;
create policy practices_read on public.practices for select to vet_app using (id = (select app_practice_id()));

drop policy memberships_read on public.memberships;
create policy memberships_read on public.memberships for select to vet_app using (practice_id = (select app_practice_id()));

drop policy cards_read on public.cards;
create policy cards_read on public.cards for select to vet_app using (
  (select app_is_admin()) or (status = 'published' and (bank = 'demo' or (select app_practice_id()) is not null))
);

drop policy sessions_read on public.game_sessions;
drop policy sessions_write on public.game_sessions;
drop policy sessions_update on public.game_sessions;
create policy sessions_read on public.game_sessions for select to vet_app using (practice_id = (select app_practice_id()));
create policy sessions_write on public.game_sessions for insert to vet_app with check (practice_id = (select app_practice_id()));
create policy sessions_update on public.game_sessions for update to vet_app
  using (practice_id = (select app_practice_id())) with check (practice_id = (select app_practice_id()));

drop policy records_read on public.records;
drop policy records_write on public.records;
drop policy records_update on public.records;
create policy records_read on public.records for select to vet_app using (
  practice_id = (select app_practice_id()) and ((select app_role()) = 'owner' or person_key = (select app_person_key()))
);
create policy records_write on public.records for insert to vet_app with check (practice_id = (select app_practice_id()));
create policy records_update on public.records for update to vet_app using (
  practice_id = (select app_practice_id()) and ((select app_role()) = 'owner' or person_key = (select app_person_key()))
) with check (practice_id = (select app_practice_id()));

drop policy invitations_owner on public.invitations;
create policy invitations_owner on public.invitations for all to vet_app
  using (practice_id = (select app_practice_id()) and (select app_role()) = 'owner')
  with check (practice_id = (select app_practice_id()) and (select app_role()) = 'owner' and created_by = (select app_user_id()));

drop policy memberships_remove on public.memberships;
create policy memberships_remove on public.memberships for delete to vet_app
  using (practice_id = (select app_practice_id()) and (select app_role()) = 'owner' and role = 'member');

drop policy cards_admin_insert on public.cards;
drop policy cards_admin_update on public.cards;
drop policy card_versions_admin on public.card_versions;
create policy cards_admin_insert on public.cards for insert to vet_app with check ((select app_is_admin()));
create policy cards_admin_update on public.cards for update to vet_app using ((select app_is_admin())) with check ((select app_is_admin()));
create policy card_versions_admin on public.card_versions for all to vet_app using ((select app_is_admin())) with check ((select app_is_admin()));

drop policy card_reports_admin_read on public.card_reports;
drop policy card_reports_admin_update on public.card_reports;
create policy card_reports_admin_read on public.card_reports for select to vet_app using ((select app_is_admin()));
create policy card_reports_admin_update on public.card_reports for update to vet_app using ((select app_is_admin())) with check ((select app_is_admin()));

drop policy card_stats_admin_read on public.card_stats;
create policy card_stats_admin_read on public.card_stats for select to vet_app using ((select app_is_admin()));

drop policy card_images_admin_insert on public.card_images;
drop policy card_images_admin_update on public.card_images;
create policy card_images_admin_insert on public.card_images for insert to vet_app with check ((select app_is_admin()));
create policy card_images_admin_update on public.card_images for update to vet_app using ((select app_is_admin())) with check ((select app_is_admin()));

-- ---- incremental sync ---------------------------------------------------------
-- When the server last wrote the record: on insert, and when its reflection moves forward.
alter table public.records add column changed_at timestamptz not null default now();
create index records_changed_idx on public.records (practice_id, changed_at);

create or replace function public.records_guard() returns trigger language plpgsql as $$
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
  if (new.reflection, new.reflection_edited_at) is distinct from (old.reflection, old.reflection_edited_at) then
    new.changed_at := now();
  else
    new.changed_at := old.changed_at;
  end if;
  return new;
end $$;

-- ---- reports, one call per batch ------------------------------------------------
/** File several reports at once; returns how many were stored (see report_card). */
create function public.report_cards(p_reports jsonb) returns integer
  language sql security definer set search_path = public as $$
    select count(*)::int from jsonb_to_recordset(p_reports) as r(id uuid, card_id text, lang text, reason text, comment text, at timestamptz)
     where report_card(r.id, r.card_id, r.lang, r.reason, r.comment, r.at)
$$;

revoke execute on function public.report_cards(jsonb) from public;
grant execute on function public.report_cards(jsonb) to vet_app;

-- ---- retention ---------------------------------------------------------------------
create index game_sessions_started_idx on public.game_sessions (started_at);
create index invitations_created_by_idx on public.invitations (created_by);
create index card_reports_reporter_idx on public.card_reports (reporter_id);

create or replace function public.purge_expired() returns jsonb
  language plpgsql security definer set search_path = public as $$
declare practices_n int; invitations_n int; reports_n int; records_n int; sessions_n int; batches_n int;
begin
  -- Several servers may start together: one purge at a time, the others skip.
  if not pg_try_advisory_xact_lock(hashtext('vet-rounds.purge_expired')) then
    return jsonb_build_object('skipped', true);
  end if;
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
  -- A device resends a batch within minutes, never a month later.
  delete from stats_batches where received_at < now() - interval '30 days';
  get diagnostics batches_n = row_count;
  return jsonb_build_object('practices', practices_n, 'invitations', invitations_n, 'reports', reports_n, 'records', records_n, 'sessions', sessions_n, 'statsBatches', batches_n);
end $$;

revoke execute on function public.purge_expired() from public;
