# @vet-rounds/api

The HTTP contract, defined once with Effect `HttpApi` (`effect/http-api`). The
server implements it; the web app derives a typed client from it. No logic here.

- One `HttpApiGroup` per area in `src/groups.ts`; errors in `src/errors.ts`.
- Protected groups use the `Authentication` middleware (Supabase bearer token).
- Request and response shapes come from `@vet-rounds/domain` or are declared here as Schemas.
- Changing an endpoint changes the server and the web client at compile time: run `pnpm check`.
- Reference: `node_modules/effect/ai-docs/src/51_http-server/` (official examples for this version).
