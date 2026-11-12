import { NodeRuntime } from "@effect/platform-node"
import { Effect } from "effect"
import { SqlClient } from "effect/sql"
import { PgLive } from "../db.ts"

/**
 * Make an account an administrator of the card bank (SPEC CPT-13). Operators
 * only: it runs with the privileged connection, never through the API.
 * The person must have signed in once with Google.
 *
 *   pnpm --filter @vet-rounds/server admin:grant max@example.com
 *   pnpm --filter @vet-rounds/server admin:grant --revoke max@example.com
 */
const args = process.argv.slice(2)
const revoke = args.includes("--revoke")
const email = args.find((a) => !a.startsWith("--"))

Effect.gen(function* () {
  if (!email) return yield* Effect.fail(new Error("Usage: admin:grant [--revoke] <email>"))
  const sql = yield* SqlClient.SqlClient
  const users = yield* sql<{ id: string }>`select id::text from auth.users where lower(email) = lower(${email})`
  const user = users[0]
  if (!user) return yield* Effect.fail(new Error(`No account for ${email}: they must sign in once with Google first.`))
  if (revoke) yield* sql`delete from admins where user_id = ${user.id}`
  else yield* sql`insert into admins (user_id) values (${user.id}) on conflict do nothing`
  yield* Effect.log(`${email} is ${revoke ? "no longer" : "now"} an administrator`)
}).pipe(Effect.provide(PgLive), NodeRuntime.runMain)
