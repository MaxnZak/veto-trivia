-- Card images (SPEC ADM-20; TECH-SPEC §5.4, Q14). Kept in the database beside
-- the cards rather than in Storage: a handful of pictures (ECG, ultrasound,
-- neurological postures), backed up with the bank, served by the API with no
-- extra key to hold. Every image is a PNG; the admin form converts on upload.

create table public.card_images (
  -- The file name a card points at: card.image is "images/<name>".
  name       text primary key check (name ~ '^[a-z0-9][a-z0-9-]{0,80}\.png$'),
  bytes      bytea not null check (octet_length(bytes) between 1 and 3000000),
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.card_images enable row level security;
alter table public.card_images force row level security;

grant select, insert, update on public.card_images to vet_app;

-- Anyone may see an image: without its card it says little, and an <img> sends no token.
create policy card_images_read on public.card_images for select to vet_app using (true);
create policy card_images_admin_insert on public.card_images for insert to vet_app with check (app_is_admin());
create policy card_images_admin_update on public.card_images for update to vet_app using (app_is_admin()) with check (app_is_admin());
