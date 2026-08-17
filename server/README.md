# Veto Trivia server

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
opens a transaction and sets `app.profile_id`; the policies in
`migrations/001_init.sql` read it back. A query that forgets it sees
nothing at all, which is the right way for that mistake to fail. Note the
`force row level security` lines — Railway's database user owns these
tables, and an owner bypasses its own policies without them.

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
