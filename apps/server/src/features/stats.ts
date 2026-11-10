import type { AuthUser, SendStats } from "@vet-rounds/api"
import { Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { Db } from "../db.ts"

/*
 * Calibration counters from games (SPEC ADM-15, ADM-16). The database function
 * record_stats adds them to per-card totals with no identity kept, and skips
 * administrators' games, demo cards and batches already counted.
 */
export class Stats extends Context.Service<Stats, { readonly send: (user: AuthUser, input: SendStats) => Effect.Effect<number> }>()("vet-rounds/Stats") {
  static readonly layer = Layer.effect(
    Stats,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db
      const send = Effect.fn("Stats.send")(function* (user: AuthUser, input: SendStats) {
        if (!input.cards.length) return 0
        const [row] = yield* db.asUser(user.userId, sql<{ counted: number }>`select record_stats(${input.batchId}::uuid, ${JSON.stringify(input.cards)}::jsonb) as counted`)
        return row?.counted ?? 0
      }, Effect.orDie)
      return Stats.of({ send })
    }),
  )
}
