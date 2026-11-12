# @vet-rounds/server

Effect v4 backend (TECH-SPEC §5). Runs TypeScript directly on Node (no build):
only erasable syntax is allowed (no enums, no parameter properties).

## Layout

- `src/main.ts`: wiring and start-up. `src/http.ts`: thin handlers, one per endpoint.
- `src/features/*.ts`: one service per area (Profiles, Practice, Bank, Sync, Admin, Reports, Stats, Images). SQL lives here.
- `src/retention.ts`: the daily purge of expired data (docs/spec/RGPD.md).
- `src/db.ts`: `Db.asUser(userId, effect)` is the only way to query tenant data.
- `src/auth.ts`: verifies the Supabase access token (JWKS, ES256).
- `src/seed.ts`, `src/scripts/`: operator tasks (bank import).

## Rules

- Never query practice data outside `Db.asUser`: row level security in
  `supabase/migrations` is what keeps practices apart. Do not add a privileged path.
- Never trust an id from the request to say which practice someone belongs to;
  the database derives it from the user.
- Schema changes are new files in `supabase/migrations`, never edits of applied ones.
- Every endpoint gets an integration test in `test/` (real Postgres in Docker,
  real migrations). Name tests after the requirement id.

## Run

- Tests: `pnpm test -- --project server` (needs Docker; starts `vet-rounds-test-db`).
- Locally: follow **Local setup** in the root `AGENTS.md` (`pnpm setup:local`, then `pnpm server`).
  `seed:bank` re-imports `docs/spec/data` (cards and pictures) over the bank; `--if-empty` leaves a
  bank that has cards alone.
- Administrators of the card bank (SPEC CPT-13) are granted by the operator, never
  through the API: `pnpm --filter @vet-rounds/server admin:grant <email>` (the person
  signs in once first, with Google or `pnpm dev:login`; `--revoke` removes the right).
- Effect reference for this version: `node_modules/effect/ai-docs/`.
