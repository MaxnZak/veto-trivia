-- ============================================================
-- Editing the card bank from the admin space (SPEC §6.4, ADM-20..28).
--
-- Only administrators write cards. Every change keeps the previous state
-- in card_versions, written by the database itself, so no code path can
-- edit a card without leaving its history (ADM-27).
-- ============================================================

-- Who made the current version: an administrator's email, shown in the history.
alter table public.cards add column updated_by text;

create table public.card_versions (
  card_id    text not null references public.cards (id) on delete cascade,
  version    integer not null,
  bank       text not null,
  status     text not null,
  content    jsonb not null,
  -- When and by whom this version was made (not when it was replaced).
  edited_at  timestamptz not null,
  edited_by  text,
  primary key (card_id, version)
);

create function public.cards_keep_version() returns trigger language plpgsql as $$
begin
  if (old.bank, old.status, old.content) is distinct from (new.bank, new.status, new.content) then
    insert into card_versions (card_id, version, bank, status, content, edited_at, edited_by)
      values (old.id, old.version, old.bank, old.status, old.content, old.updated_at, old.updated_by)
      on conflict (card_id, version) do nothing;
  end if;
  return new;
end $$;
create trigger cards_keep_version after update on public.cards for each row execute function public.cards_keep_version();

alter table public.card_versions enable row level security;
alter table public.card_versions force row level security;

grant insert on public.cards to vet_app;
grant update (bank, status, version, content, updated_at, updated_by) on public.cards to vet_app;
grant select, insert on public.card_versions to vet_app;

create policy cards_admin_insert on public.cards for insert to vet_app with check (app_is_admin());
create policy cards_admin_update on public.cards for update to vet_app using (app_is_admin()) with check (app_is_admin());
create policy card_versions_admin on public.card_versions for all to vet_app using (app_is_admin()) with check (app_is_admin());
