import { PgClient } from "@effect/sql-pg"
import { Config, Context, Duration, Effect, Layer } from "effect"
import { SqlClient, type SqlError } from "effect/sql"

/**
 * The only way to query tenant data (TECH-SPEC §5.3). `asUser` opens a
 * transaction, records who is asking, and drops to `vet_app`, a role without
 * BYPASSRLS: the row level security policies of supabase/migrations decide
 * what that person may read or write. A query run outside asUser sees nothing.
 */
export class Db extends Context.Service<
  Db,
  {
    readonly asUser: <A, E, R>(userId: string | null, effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E | SqlError.SqlError, R>
  }
>()("vet-rounds/Db") {
  static readonly layer = Layer.effect(
    Db,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      return Db.of({
        asUser: (userId, effect) =>
          sql.withTransaction(
            Effect.gen(function* () {
              // One round trip: `set_config('role', …, true)` is `set local role`.
              yield* sql`select set_config('app.user_id', ${userId ?? ""}, true), set_config('role', 'vet_app', true)`
              return yield* effect
            }),
          ),
      })
    }),
  )
}

/**
 * Postgres from DATABASE_URL. Prepared statements are off by default so the
 * Supabase pooler works in transaction mode (TECH-SPEC Q13); set
 * DATABASE_PREPARE=true on a session-mode or direct connection.
 */
export const PgLive = PgClient.layerConfig({
  url: Config.Redacted("DATABASE_URL"),
  prepare: Config.Boolean("DATABASE_PREPARE").pipe(Config.withDefault(false)),
  maxConnections: Config.Int("DATABASE_MAX_CONNECTIONS").pipe(Config.withDefault(10)),
  // Give idle connections back to the pooler, and fail fast rather than queue forever when it is unreachable.
  idleTimeout: Config.Duration("DATABASE_IDLE_TIMEOUT").pipe(Config.withDefault(Duration.seconds(60))),
  connectTimeout: Config.Duration("DATABASE_CONNECT_TIMEOUT").pipe(Config.withDefault(Duration.seconds(10))),
})
