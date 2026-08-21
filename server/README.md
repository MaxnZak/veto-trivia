# The Vet Rounds server

One service that serves the game and the API behind it. Same origin on
purpose: the session cookie needs no CORS allowances and there is no
cross-site request to forge.

`pg` is the only runtime dependency. Everything else is Node's standard
library — a small dependency tree is a property worth keeping for
something holding other people's professional records.

```
src/index.js          routing, static files, shutdown
src/db.js             the pool, and asProfile() — the only way to read tenant data
src/passwords.js      scrypt hashing
src/sessions.js       login sessions: random token in a cookie, sha256 in the table
src/http.js           bodies, replies, throttling, the static allowlist
src/routes/auth.js    signup, login, logout, me
src/routes/sync.js    the practice's CPD store, up and down
migrations/           applied in order, once each, by scripts/migrate.js
```

## Running it locally

You need a Postgres to point at. Then:

```bash
cp server/.env.example server/.env    # edit DATABASE_URL
npm install
npm run migrate
npm start
```

The game is then on http://localhost:4173 with the API under `/api`.
Leave `NODE_ENV` unset locally — setting it to `production` makes the
session cookie `Secure`, and you will not stay signed in over plain http.

## Deploying to Railway

1. **New project → Deploy from GitHub repo**, pointing at this repository.
   Leave the root directory alone; `package.json` and `railway.json` are
   both at the top level and Nixpacks will find them.
2. **Add a Postgres service** to the same project, *before* the first
   deploy — `railway.json` runs the migration on start, so a deploy with
   no database fails. Then, on the app service, add the variable
   explicitly:

   ```
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   NODE_ENV=production
   ```

   Adding a database to the project makes the reference available; it
   does not set it on the app service for you.
3. **Pick the region when you create the project.** `europe-west4` for
   UK and EU practices. Moving later means a database migration, not a
   setting.
4. Deploy. `railway.json` runs `npm run migrate && npm start`, so the
   schema is applied before the server accepts a request, and the health
   check at `/api/health` fails the deploy if the database is unreachable.

`PORT` is set by Railway; do not override it. `NODE_ENV=production` is
worth setting explicitly so the cookie is `Secure`.

## Endpoints

| | |
|---|---|
| `GET /api/health` | 200 with a reachable database, 503 without |
| `POST /api/auth/signup` | `{practiceName, displayName, email, password, country}` — creates practice, user and owner profile in one transaction |
| `POST /api/auth/login` | `{email, password}` |
| `POST /api/auth/logout` | |
| `GET /api/auth/me` | `{user: null}` when signed out — not a 401, so the page can boot either way |
| `GET /api/sync` | the practice's whole CPD store |
| `POST /api/sync` | `{sessions:{…}}` up, merged store back |

## What holds this together

**Tenant isolation is row level security, not route code.** `asProfile()`
opens a transaction, sets `app.profile_id`, and drops to the `veto_app`
role; the policies in `migrations/001_init.sql` read the setting back. A
query that forgets it sees nothing at all, which is the right way for that
mistake to fail.

The `set local role veto_app` in `asProfile()` is not optional and not
tidiness. Railway connects you as `postgres`, which is a superuser with
`rolbypassrls`, and **a superuser bypasses row level security no matter
how forcefully it is enabled** — `force row level security` raises the bar
for a table's owner, not for a superuser. Without that line every policy
in the migrations is decorative and each practice can read all the others'
CPD records. This was true of the first deploy of this server, and it
looked completely fine from the outside: the tables reported
`rowsecurity=true`, all nine policies were present, and
`current_practice_id()` resolved correctly. `server/scripts/rls-check.js`
exists because reading the schema cannot tell you this and only a live
two-tenant probe can.

**The browser's copy is scoped too.** Tenant isolation on the server
answers "what may this cookie read". It does not answer "whose records
are in this laptop's `localStorage`", and on a shared machine those are
different questions: practice A signs in, syncs down, signs out, and
without a stamp the next practice to sign in has the client push A's
records into B's account — a write that is correctly authenticated as B
and that no policy will refuse. `CPD.adopt()` in `js/cpd.js` binds the
local store to a practice id and discards it when a different one signs
in; `CPD.release()` clears it on sign-out, but only after `CPD.flush()`
confirms the server has it.

**A scored record is immutable.** `records_guard()` rejects any update
touching a score, leaving only `reflection` editable. If the vet a record
describes can edit their own numbers, the evidence pack is worthless, and
this cannot be enforced in a browser.

**Passwords** are scrypt with N=32768, r=8, p=1, per-user salt, compared
in constant time. A login for an address with no account is verified
against a decoy hash so it takes the same time as a real one.

## Known gaps

- **Invites are not built.** A practice is one owner until they are; the
  `role` column and the check exist, the route does not.
- **No password reset**, which needs an email provider.
- **No email verification**, so a typo'd address locks someone out.
- **Throttling is in-memory**, so it resets on deploy and does not span
  replicas. It makes guessing slow, not impossible.
- **Reflection conflicts resolve last-writer-wins** without comparing
  timestamps, so an older laptop syncing late can overwrite a newer
  reflection. Sessions and scores do compare `updated_at`; reflections
  should too.

## Verifying a deployment

Isolation cannot be confirmed by reading the schema. To check a live
environment, temporarily set the start command to

```
npm run migrate && node server/scripts/rls-check.js && npm start
```

and read the deploy log. It prints the connected role, whether RLS is
enabled and forced per table, and — the part that matters — what each
profile can actually see through `asProfile()`. Two profiles in different
practices must each see only their own sessions. Put the start command
back afterwards; the script writes a reflection as part of testing that
reflections are editable.

`server/scripts/purge-test-data.js` removes accounts in the reserved
`.test` TLD and any practice left empty behind them. Run it the same way
after testing against a real environment.
