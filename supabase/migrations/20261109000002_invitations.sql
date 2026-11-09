-- ============================================================
-- Invitations and members (SPEC CPT-11, CPT-16..18, decision D12).
--
-- The owner makes a link; whoever opens it signs in with Google and joins
-- the practice as a member. The link's secret is shown once and only its
-- SHA-256 is stored, so a copy of the database cannot be used to join.
-- ============================================================

create table public.invitations (
  id          uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices (id) on delete cascade,
  -- hex SHA-256 of the secret in the link
  token_hash  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  -- A link lasts 7 days (SPEC CPT-11).
  expires_at  timestamptz not null default now() + interval '7 days',
  revoked_at  timestamptz
);
create index invitations_practice_idx on public.invitations (practice_id, created_at desc);

alter table public.invitations enable row level security;
alter table public.invitations force row level security;

grant select, insert on public.invitations to vet_app;
grant update (revoked_at) on public.invitations to vet_app;
grant delete on public.memberships to vet_app;

-- Only the owner sees, makes and revokes the practice's links.
create policy invitations_owner on public.invitations for all to vet_app
  using (practice_id = app_practice_id() and app_role() = 'owner')
  with check (practice_id = app_practice_id() and app_role() = 'owner' and created_by = app_user_id());

-- The owner removes a member; never themselves, never another owner (SPEC CPT-18).
-- The member's records stay with the practice: they are keyed by name, not by account (CPT-25).
create policy memberships_remove on public.memberships for delete to vet_app
  using (practice_id = app_practice_id() and app_role() = 'owner' and role = 'member');

/** What a link says about itself, to anyone holding it, signed in or not (SPEC CPT-16, CPT-17). */
create function public.invitation_preview(p_token_hash text)
  returns table (practice_name text, expires_at timestamptz, status text)
  language sql stable security definer set search_path = public as $$
    select p.name, i.expires_at,
           case when i.revoked_at is not null then 'revoked'
                when i.expires_at <= now() then 'expired'
                else 'valid' end
      from invitations i join practices p on p.id = i.practice_id
     where i.token_hash = p_token_hash $$;

/**
 * Join through a link, atomically. Returns what happened rather than raising,
 * so the server can answer each case with a clear message (SPEC CPT-17):
 * 'joined', 'unknown', 'revoked', 'expired', 'member' (already in a practice)
 * or 'name_taken' (someone in the practice already uses that name on records).
 */
create function public.accept_invitation(p_token_hash text, p_display_name text, p_person_key text)
  returns text language plpgsql security definer set search_path = public as $$
declare
  inv invitations%rowtype;
begin
  if app_user_id() is null then raise exception 'no user' using errcode = '28000'; end if;
  select * into inv from invitations where token_hash = p_token_hash for update;
  if not found then return 'unknown'; end if;
  if inv.revoked_at is not null then return 'revoked'; end if;
  if inv.expires_at <= now() then return 'expired'; end if;
  if exists (select 1 from memberships where user_id = app_user_id()) then return 'member'; end if;
  if exists (select 1 from memberships where practice_id = inv.practice_id and person_key = p_person_key) then return 'name_taken'; end if;
  insert into memberships (user_id, practice_id, role, display_name, person_key)
    values (app_user_id(), inv.practice_id, 'member', p_display_name, p_person_key);
  return 'joined';
end $$;

-- Supabase exposes the public schema to its own API roles: these functions are for the server only.
revoke execute on function public.invitation_preview(text), public.accept_invitation(text, text, text) from public;
grant execute on function public.invitation_preview(text), public.accept_invitation(text, text, text) to vet_app;
