# @vet-rounds/server

Effect v4 backend (TECH-SPEC §5). Runs TypeScript directly on Node (no build):
only erasable syntax is allowed (no enums, no parameter properties).

## Layout

- `src/main.ts`: wiring and start-up. `src/http.ts`: thin handlers, one per endpoint.
- `src/features/*.ts`: one service per area (Profiles, Bank, Sync). SQL lives here.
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
- Locally against Supabase: `pnpm db:keys` once, `pnpm db:start`, copy `.env.example`
  to `.env`, `pnpm --filter @vet-rounds/server seed:bank`, then `pnpm server`.
- Administrators of the card bank (SPEC CPT-13) are granted by the operator, never
  through the API: `pnpm --filter @vet-rounds/server admin:grant <email>` (the person
  signs in with Google once first; `--revoke` removes the right).
- Effect reference for this version: `node_modules/effect/ai-docs/`.
