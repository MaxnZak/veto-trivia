import { Duration, Effect, Layer, Schedule } from "effect"
import { SqlClient } from "effect/sql"

/*
 * Retention (docs/spec/RGPD.md §2, §4): once at start-up, then every day, the
 * server runs purge_expired() with its own login role. It deletes practices
 * closed 30 days ago, invitations expired 90 days ago, records six years
 * after their session, and strips the names from reports handled two years
 * ago. A failure is logged and retried the next day; it never stops the API.
 */
export const RetentionLive = Layer.effectDiscard(
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const purge = sql<{ purged: unknown }>`select purge_expired() as purged`.pipe(
      Effect.tap(([row]) => Effect.log("retention purge", row?.purged)),
      Effect.catchCause((cause) => Effect.logWarning("retention purge failed", cause)),
    )
    yield* Effect.forkScoped(purge.pipe(Effect.repeat(Schedule.spaced(Duration.hours(24)))))
  }),
)
