# The Vet Rounds — guide for coding agents

A veterinary trivia game played around one shared screen, which turns each
session into a CPD record for every participant.

## Who you are working for

The app is maintained by **Max, a veterinarian, not a developer**. He asks an AI
agent (you) to do things for him, in French. So:

- Do the technical work yourself: install, run, fix, test. Do not hand him commands
  to type unless something truly needs him (a password, a click in a Google console,
  installing Docker on his computer). Then say exactly where to click, step by step.
- Explain what you did in plain French, without jargon: what changed for the people
  who play, what he should look at, and what you could not check.
- Ask before anything that deletes data, touches the production project or spends money.
- Never paste a secret (key, password, token) into a chat or a commit. Secrets live in
  the `.env` files listed below, which git ignores.

## Local setup (read this when asked to run, try or test the app)

Everything runs on the computer: a small Supabase (database and sign-in) in Docker,
the API on port 4000, the web app on port 5173.

**What the computer needs once** (check, and install what is missing):

| Tool | Check | If missing |
|---|---|---|
| Git | `git --version` | macOS: `xcode-select --install`; otherwise https://git-scm.com |
| Node 24 or newer | `node --version` | https://nodejs.org (the LTS installer), or `brew install node` |
| pnpm 12.18 | `pnpm --version` | `corepack enable` (Node ships it); if that fails: `npm install -g pnpm@12.18.0` |
| Docker Desktop, **running** | `docker info` | https://www.docker.com/products/docker-desktop — Max installs it and starts it; it must stay open |

**First time**, from the repository folder:

```sh
pnpm install          # the libraries
pnpm setup:local      # keys, config files, local Supabase, the card bank (5–10 min the first time)
```

`pnpm setup:local` is safe to run again at any time: it keeps what is already there
(it never overwrites a `.env` file or reseeds a bank that has cards). Read its output:
it stops with a plain message if Node or Docker is missing.

**Every time**, in two terminals (or two background processes), leave both running:

```sh
pnpm server           # API → http://127.0.0.1:4000
pnpm web              # app → http://localhost:5173
```

Then open http://localhost:5173. The **demo game** works without signing in.

**Signing in locally without Google:** `pnpm dev:login` (or `pnpm dev:login someone@example.test`)
creates a local test account and prints a link; open it and the app is signed in as that
account for 12 hours. A new account first creates its practice. To try the admin space:
`pnpm --filter @vet-rounds/server admin:grant max-test@example.test`. To try a member, sign in
as a second test account and open an invitation link made by the owner. This only works on
the local stack (the token is signed with the local key) and the `/dev-login` page does not
exist in a production build.

**Signing in with Google locally** (only to test the real Google flow): in the Google Cloud
console, create an OAuth client of type "Web application" with
`http://127.0.0.1:54321/auth/v1/callback` as an authorised redirect URI; put its id and secret in
`supabase/.env` (`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`);
then `pnpm db:stop && pnpm db:start`.

**After pulling new code** (`git pull`):

```sh
pnpm install          # new libraries, if any
pnpm db:migrate       # new database migrations, keeps the data
pnpm check            # everything still passes
```

**Files that are local only** (git ignores them; `setup:local` creates them):
`supabase/signing_keys.json` (the local sign-in key), `supabase/.env` (Google client, optional),
`apps/server/.env` (database address), `apps/web/.env.local` (Supabase address and public key).

**When something goes wrong:**

| Symptom | What to do |
|---|---|
| `docker` errors, "Cannot connect to the Docker daemon" | Docker Desktop is not running: ask Max to open it, wait until it says running, retry |
| "port is already allocated" / address in use | another copy is running: `pnpm db:stop`, stop the old `pnpm server` / `pnpm web`, retry |
| The web app shows errors after switching branches or pulling | stop `pnpm web` and start it again (Vite keeps a cache of the old files) |
| Sign-in or `/api` calls fail | `pnpm server` is not running, or `pnpm db:start` was not run |
| The local data is a mess and Max agrees to lose it | `pnpm db:reset` (wipes and re-applies every migration), then `pnpm setup:local` |
| Tests fail on the server project | Docker must be running: the tests start their own throwaway database (`vet-rounds-test-db`) |
| `pnpm dev:login` link expired | run `pnpm dev:login` again |

## Production

The app is live at **https://vetotrivia.lol**, on a VPS with self-hosted Supabase. To put a new
version online: `pnpm check`, commit, push `main` (only when Max asks): CI checks it and deploys it. Everything
about it (rollback, backups, administrators, Google sign-in) is in [`deploy/README.md`](deploy/README.md).

## Read first

- What the product does: [`docs/spec/SPEC.md`](docs/spec/SPEC.md). Requirements
  have ids (`JEU-23`, `CPD-31`…). Quote them in tests and commit messages.
- How it is built: [`docs/spec/TECH-SPEC.md`](docs/spec/TECH-SPEC.md).
- Personal data and its rules: [`docs/spec/RGPD.md`](docs/spec/RGPD.md). Card content questions for Max: [`docs/spec/data/REVUE-CONTENU.md`](docs/spec/data/REVUE-CONTENU.md).
- The card content to import: [`docs/spec/data/`](docs/spec/data/).
- The `AGENTS.md` of the package you are changing.

## Commands

| Command | What it does |
|---|---|
| `pnpm install` | Install everything (pnpm only, never npm or yarn) |
| `pnpm check` | Typecheck, lint, package boundaries and tests. **Your work is done when this passes.** |
| `pnpm test` | All tests; `pnpm test -- --project engine` for one package |
| `pnpm test:watch` | Tests in watch mode |
| `pnpm setup:local` | Everything a fresh computer needs, then idempotent (see Local setup) |
| `pnpm db:start` / `db:stop` / `db:reset` | Local Supabase stack (Docker); `db:reset` **wipes the local data** |
| `pnpm db:migrate` | Apply new migrations to the local database, keeping its data |
| `pnpm dev:login [email]` | Link that opens the local app signed in as a test account |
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

- Work on `main`. Commit when `pnpm check` passes; push only when Max asks.
- One logical change per commit, message in English, mention the requirement ids.
- Never commit a `.env` file or `supabase/signing_keys.json`.
