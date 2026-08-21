# Practice accounts — how this is being built

The Vet Rounds was a static page: no server, no accounts, CPD records in
`localStorage` with an optional POST to a localhost-only helper. Practice
accounts make it a hosted product. This is the plan for that, written down
because the order matters more than the code.

The backend lives in `server/` and is deployed to Railway with its
Postgres. `server/README.md` covers running and deploying it; this file is
the reasoning.

## The one decision that shapes everything

**Offline-first is kept, not replaced.** The game is played on a shared
screen in a practice room, often on patchy wifi, and a session that cannot
be recorded because the network dropped is CPD evidence lost. So
`localStorage` stays the working store and the server is a sync target,
rather than the browser reading and writing the database directly.

This is cheaper than it sounds, because the merge rule already exists.
`merge()` in `js/cpd.js` resolves two copies of a session by newest
`updatedAt`, which maps exactly onto the `updated_at` column. Sync is that
same rule run against a table instead of a file.

The consequence to accept: a record can exist on one laptop and not yet on
the server. The dashboard has to say which, or a manager will assemble an
evidence pack that is quietly missing last Tuesday.

## Why not Supabase

The earlier plan used Supabase for managed auth. Railway hosts a service
and a database, not an auth product, so the server owns passwords and
sessions itself — `server/src/passwords.js` and `server/src/sessions.js`.

That is a real trade. Supabase would have brought password reset, email
verification and 2FA already built and already attacked. Those are now
ours to write, and until they are, the gaps listed at the end of
`server/README.md` are gaps in the product. The parts that are genuinely
dangerous to hand-roll — the hashing and the token handling — use standard
library primitives at documented parameters rather than anything invented.

## Tenancy and integrity

`server/migrations/001_init.sql` holds both. Two things in it are
load-bearing:

- **Isolation is row level security, not application code.** Every policy
  filters on `current_practice_id()`, read from a setting the server
  applies per transaction. A mistake in a route handler cannot spill one
  practice's records into another's, which is the failure that would
  actually end the product.
- **A scored record is immutable.** `records_guard()` rejects any update
  that touches a score, leaving only `reflection` editable. If the person
  a record describes can edit their own numbers, the evidence is worth
  nothing — and this has to be in the database, because the caller is
  JavaScript on someone else's laptop.

Guests are first-class: `records.profile_id` is nullable, because the game
is played on a shared screen and not everyone at the table has an account.
Records join to accounts by `person_key`, the same normalisation
`js/cpd.js` uses, with the same limitation — "A. Patel" and "Anita Patel"
remain two different people. The server's copy is tested against the
browser's rather than assumed to match.

## Data protection

CPD records name identifiable veterinary professionals and describe their
performance. Hosting them for other practices makes you a data controller
under UK GDPR. Before the first real practice signs up:

- **Region.** Create the Railway project in `europe-west4`. Moving later
  is a database migration, not a setting.
- **Processor agreement.** Get Railway's DPA in place. A hobby project
  holding other practices' records is still processing personal data.
- **Deletion vs retention.** A vet asking for erasure collides with a
  practice needing to keep its CPD evidence. Decide before someone asks:
  most likely, detach `profile_id` and keep the record under the typed
  name, which is what `on delete set null` already does.
- **The disclaimer matters more, not less.** Accounts make the product
  look institutional. The wording at `js/cpd.js:44` about not being
  RCVS-accredited belongs on the sign-up page too, not just the export.

## Build order

1. ~~Schema, auth, sync endpoints.~~ Done — `server/`.
2. ~~Deploy.~~ Done — Railway.
3. ~~Front end.~~ Done — `js/auth.js`, and `js/cpd.js` pointed at
   `/api/sync` instead of the local file.
4. **Invites.** Owner generates a token, member redeems it. The `role`
   column exists; the route does not.
5. **Password reset and email verification.** Needs an email provider.
6. ~~Migration.~~ Done — `CPD.adopt()`. Records already in a browser join
   whichever practice signs in there first.

## Who can reach the records

The game is playable signed out and always will be; CPD records are not.
On a hosted deployment all three ways into them — the dashboard button,
the button after a game, and the quit dialog — go through `guarded()` in
`js/cpd-ui.js`, which opens `Auth.gate()` instead, then runs what was
asked for once somebody is signed in.

Opened from the file system, or served by `tools/serve.py`, there is no
server and so no account to have, and the gate stands aside. `Auth.hosted`
is what tells the two apart: true when `/api/auth/me` answers at all, even
with `{user:null}`.

**The browser's copy is stamped with a practice id.** `CPD.adopt()` binds
the local store to whoever signs in, discarding it first if it belongs to
someone else; `CPD.release()` drops it on sign-out, but only once
`CPD.flush()` confirms the server has it — a lost CPD record is worse than
a stale one. Without the stamp a shared laptop leaks: practice A signs in,
pulls their records down, signs out, and the next practice to sign in has
`syncNow()` push A's records into *their* account. Row level security
cannot help there. The write arrives with B's own cookie, correctly
authenticated, carrying data that was never theirs.

## What is blocked on you

I cannot create the Railway account — creating accounts and entering
credentials is yours to do. Once you have a Railway project with a
Postgres service attached, `DATABASE_URL` is injected automatically and
the deploy should come up on its own.

If you want me to verify it end to end, I need a `DATABASE_URL` I can
reach — a throwaway database with no real practice data in it. Do not
paste the production one into a chat: rotate it in Railway rather than
deleting the message if it ever happens, because anything already read
stays read.
