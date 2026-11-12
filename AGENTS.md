# The Vet Rounds — guide for coding agents

A veterinary trivia game played around one shared screen, which turns each
session into a CPD record for every participant. This branch (`rebuild`) is a
rewrite from scratch; the previous app lives on `main` for reference only.

## Read first

- What the product does: [`docs/spec/SPEC.md`](docs/spec/SPEC.md). Requirements
  have ids (`JEU-23`, `CPD-31`…). Quote them in tests and commit messages.
- How it is built: [`docs/spec/TECH-SPEC.md`](docs/spec/TECH-SPEC.md) (still a draft).
- The card content to import: [`docs/spec/data/`](docs/spec/data/).
- The `AGENTS.md` of the package you are changing.

## Commands

| Command | What it does |
|---|---|
| `pnpm install` | Install everything (pnpm only, never npm or yarn) |
| `pnpm check` | Typecheck, lint, package boundaries and tests. **Your work is done when this passes.** |
| `pnpm test` | All tests; `pnpm test -- --project engine` for one package |
| `pnpm test:watch` | Tests in watch mode |
| `pnpm db:start` / `db:stop` / `db:reset` | Local Supabase stack (Docker) |
| `pnpm server` | Start the API (see `apps/server/AGENTS.md`) |
| `pnpm web` | Start the web app on http://localhost:5173 (see `apps/web/AGENTS.md`) |

## Layout

| Path | Role | May import |
|---|---|---|
| `packages/domain` | Data shapes (Effect Schema) and game constants | `effect` only |
| `packages/engine` | Every rule of the game, as pure functions | `domain` |
| `packages/judge` | Scores spoken or typed answers | `domain` |
| `packages/cpd` | CPD records, reflection drafts, dashboard figures | `domain` |
| `packages/api` | The HTTP contract (Effect HttpApi) | `domain` |
| `apps/server` | Effect v4 backend, Postgres via Supabase | `domain`, `api`, `cpd`, `judge` |
| `apps/web` | React + Vite app (TanStack Router and Query, Tailwind, shadcn) | `domain`, `api`, `engine`, `judge`, `cpd` |
| `supabase/` | Database migrations and local Supabase config | — |

Boundaries are enforced by `.dependency-cruiser.cjs`. If a check fails, move the
code to the right package rather than relaxing the rule.

## Conventions

- **English** for code, comments, identifiers and commit messages. Product docs are in French.
- **TypeScript strict.** No `any`, no `enum` (use `Schema.Literals`), no non-null `!` assertions.
- **Data shapes are Effect Schemas** in `domain`. Derive the type with `typeof X.Type`; never redeclare a shape by hand.
- **Imports use the `.ts` extension** and `import { type X }` for types.
- **Effect docs for this exact version** ship in `node_modules/effect/ai-docs/`: read them before writing Effect code.
- **One way to do things.** Before adding a library or a pattern, check whether the repo already has one.
- **Pure core.** `domain`, `engine`, `judge` and `cpd` never read the clock, `Math.random`, storage, the DOM or the network: time and randomness come in through `Context`.
- **Tests name the requirement** they cover: `it("JEU-23 a wrong pick on a true/false is not up for grabs", …)`.

## Git

- Work on the `rebuild` branch. Do not push unless asked.
- One logical change per commit, message in English, mention the requirement ids.
