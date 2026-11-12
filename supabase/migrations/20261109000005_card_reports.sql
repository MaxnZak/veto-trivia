-- ============================================================
-- Reports on cards, from players to the admin inbox (SPEC ADM-50..54).
--
-- A report names who sent it and from which practice (ADM-52); both come
-- from the session, never from the request. Its id is made on the device,
-- so a report sent twice after a lost connection is stored once.
-- Only administrators read and handle reports; this gives them no access
-- to anything else of a practice (ADM-02).
-- ============================================================

create table public.card_reports (
  id             uuid primary key,
  card_id        text not null references public.cards (id) on delete cascade,
  -- The version the player saw, so a report on an old wording reads in context.
  card_version   integer not null,
  lang           text not null check (lang in ('en', 'fr', 'es')),
  reason         text not null check (reason in ('clinical', 'translation', 'image', 'duplicate', 'other')),
  comment        text check (length(comment) <= 1000),
  reporter_id    uuid references auth.users (id) on delete set null,
  -- Names as they were when the report was made, kept if the person or practice goes.
  reporter_name  text,
  practice_name  text,
  created_at     timestamptz not null default now(),
  status         text not null default 'new' check (status in ('new', 'in_progress', 'resolved', 'dismissed')),
  handled_by     text,
  handled_at     timestamptz
);
create index card_reports_inbox_idx on public.card_reports (status, created_at desc);
create index card_reports_card_idx on public.card_reports (card_id);

alter table public.card_reports enable row level security;
alter table public.card_reports force row level security;

grant select on public.card_reports to vet_app;
grant update (status, handled_by, handled_at) on public.card_reports to vet_app;

create policy card_reports_admin_read on public.card_reports for select to vet_app using (app_is_admin());
create policy card_reports_admin_update on public.card_reports for update to vet_app using (app_is_admin()) with check (app_is_admin());

/**
 * File a report as the signed-in person. Returns false when it was not stored:
 * already received (same id) or about a card that does not exist.
 */
create function public.report_card(p_id uuid, p_card_id text, p_lang text, p_reason text, p_comment text, p_at timestamptz)
  returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_version integer;
begin
  if app_user_id() is null then raise exception 'no user' using errcode = '28000'; end if;
  select version into v_version from cards where id = p_card_id;
  if not found then return false; end if;
  insert into card_reports (id, card_id, card_version, lang, reason, comment, reporter_id, reporter_name, practice_name, created_at)
    select p_id, p_card_id, v_version, p_lang, p_reason, nullif(trim(p_comment), ''), app_user_id(), m.display_name, p.name,
           -- Made offline, sent later: keep when it was made, never a time in the future.
           least(coalesce(p_at, now()), now())
      from (select 1) one
      left join memberships m on m.user_id = app_user_id()
      left join practices p on p.id = m.practice_id
    on conflict (id) do nothing;
  return found;
end $$;

revoke execute on function public.report_card(uuid, text, text, text, text, timestamptz) from public;
grant execute on function public.report_card(uuid, text, text, text, text, timestamptz) to vet_app;
