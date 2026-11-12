-- ============================================================
-- Card calibration counters (SPEC ADM-15..19).
--
-- Only totals per card: no person, practice or session is stored (ADM-16).
-- They are kept per "stats version", which moves on only when the English
-- question, answer or options change: then the card starts again from zero,
-- and the earlier totals stay readable (ADM-27).
-- ============================================================

alter table public.cards add column stats_version integer not null default 1;
grant update (stats_version) on public.cards to vet_app;

create table public.card_stats (
  card_id        text not null references public.cards (id) on delete cascade,
  stats_version  integer not null,
  draws          integer not null default 0,
  escapes        integer not null default 0,
  answers        integer not null default 0,
  correct        integer not null default 0,
  steals         integer not null default 0,
  steals_correct integer not null default 0,
  primary key (card_id, stats_version)
);

-- Batches already counted: a device that resends after a lost answer is not counted twice.
create table public.stats_batches (
  id          uuid primary key,
  received_at timestamptz not null default now()
);

alter table public.card_stats enable row level security;
alter table public.card_stats force row level security;
alter table public.stats_batches enable row level security;
alter table public.stats_batches force row level security;

grant select on public.card_stats to vet_app;
create policy card_stats_admin_read on public.card_stats for select to vet_app using (app_is_admin());

/**
 * Add a batch of counters from a game. Administrators' games, demo cards and
 * a batch already received count for nothing (ADM-15). Each counter is
 * capped per batch, so a forged request cannot swamp a card.
 * Returns the number of cards counted.
 */
create function public.record_stats(p_batch uuid, p_cards jsonb) returns integer
  language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if app_user_id() is null then raise exception 'no user' using errcode = '28000'; end if;
  if app_is_admin() then return 0; end if;
  insert into stats_batches (id) values (p_batch) on conflict (id) do nothing;
  if not found then return 0; end if;
  insert into card_stats as s (card_id, stats_version, draws, escapes, answers, correct, steals, steals_correct)
    select c.id, c.stats_version,
           least(greatest(x.draws, 0), 50), least(greatest(x.escapes, 0), 50),
           least(greatest(x.answers, 0), 50), least(greatest(x.correct, 0), least(greatest(x.answers, 0), 50)),
           least(greatest(x.steals, 0), 50), least(greatest(x."stealsCorrect", 0), least(greatest(x.steals, 0), 50))
      from jsonb_to_recordset(p_cards) as x("cardId" text, draws int, escapes int, answers int, correct int, steals int, "stealsCorrect" int)
      join cards c on c.id = x."cardId" and c.bank = 'full'
    on conflict (card_id, stats_version) do update set
      draws = s.draws + excluded.draws,
      escapes = s.escapes + excluded.escapes,
      answers = s.answers + excluded.answers,
      correct = s.correct + excluded.correct,
      steals = s.steals + excluded.steals,
      steals_correct = s.steals_correct + excluded.steals_correct;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.record_stats(uuid, jsonb) from public;
grant execute on function public.record_stats(uuid, jsonb) to vet_app;
