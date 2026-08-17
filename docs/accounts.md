# Practice accounts — how this is being built

Veto Trivia is a static page today: no server, no accounts, CPD records in
`localStorage` with an optional POST to a localhost-only helper. Practice
accounts turn it into a hosted product. This is the plan for that, written
down because the order matters more than the code.

## The one decision that shapes everything

**Offline-first is kept, not replaced.** The game is played on a shared
screen in a practice room, often on patchy wifi, and a session that cannot
be recorded because the network dropped is a session of CPD evidence lost.
So `localStorage` stays the working store and Supabase becomes a sync
target, rather than the browser reading and writing the database directly.

This is cheaper than it sounds, because the merge rule already exists.
`merge()` in `js/cpd.js` resolves two copies of a session by newest
`updatedAt`, which maps exactly onto the `updated_at` column. Sync is that
same rule run against a table instead of a file.

The consequence to accept: a record can exist on one laptop and not yet in
the database. The dashboard has to say which, or a manager will assemble an
evidence pack that is quietly missing last Tuesday.

## Tenancy and integrity

`db/schema.sql` holds both. Two things in it are load-bearing:

- **Isolation is row level security, not application code.** Every policy
  filters on `current_practice_id()`. A mistake in the front end cannot
  spill one practice's records into another's, which is the failure that
  would actually end the product.
- **A scored record is immutable.** `records_guard()` rejects any update
  that touches a score, leaving only `reflection` editable. If the person
  a record describes can edit their own numbers, the evidence is worth
  nothing — and this has to be enforced in the database, because the UI is
  JavaScript running on someone else's laptop.

Guests are first-class: `records.profile_id` is nullable, because the game
is played on a shared screen and not everyone at the table has an account.
Records are joined to accounts by `person_key`, the same normalisation
`js/cpd.js` already uses, with the same limitation — "A. Patel" and "Anita
Patel" remain two different people.

## Data protection

CPD records name identifiable veterinary professionals and describe their
performance. Hosting them for other practices makes you a data controller
under UK GDPR. Before the first real practice signs up:

- **Region.** Create the Supabase project in `eu-west-2` (London) or
  `eu-central-1`. Moving a project between regions later means a migration.
- **Processor agreement.** Supabase's DPA comes with a paid plan. The free
  tier does not give you one, so the free tier cannot hold real practice
  data.
- **Deletion vs retention.** A vet asking for erasure collides with a
  practice needing to keep its CPD evidence. Decide the answer before
  someone asks: most likely, detach `profile_id` and keep the record under
  the typed name, which is what `on delete set null` already does.
- **The disclaimer matters more, not less.** Accounts make the product look
  institutional. The wording at `js/cpd.js:44` about not being
  RCVS-accredited should be on the sign-up page too, not just the export.

## Build order

1. **Supabase project + schema.** Blocked on you — see below.
2. **Auth shell.** `js/auth.js`: sign up, sign in, sign out, password reset,
   session restore. Sign-up creates the practice and the owner profile in
   one transaction.
3. **Sync.** `js/sync.js`: push local sessions and records up, pull the
   practice's down, merge by `updated_at`. Runs on sign-in, after a session
   is confirmed, and on a timer. Never blocks play.
4. **Gating.** The game stays playable signed-out — a locked trivia game is
   a worse product. Signing in is what makes records leave the machine.
5. **Invites.** Owner generates a token, member redeems it, joins the
   practice.
6. **Migration.** An existing user's `localStorage` records are adopted into
   whichever practice they create or join on first sign-in.

Steps 2–6 are each independently shippable. Nothing before step 6 breaks
the current offline behaviour.

## What is blocked on you

I cannot create the Supabase account — creating accounts and entering
credentials is something you have to do yourself. Once you have:

1. A Supabase project, in an EU/UK region, on a paid plan if real practice
   data is going in it.
2. The **project URL** and the **anon/publishable key**. Both are safe to
   put in client-side code and safe to commit.

…then `db/schema.sql` can be applied and step 2 can start.

**Never give me the service role key.** It bypasses every policy in this
file. It belongs in server-side environment variables only, and if one is
ever pasted into a chat or a commit, rotate it in the dashboard rather than
deleting the message — anyone who already cloned still has it.
