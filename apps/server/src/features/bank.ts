import { Card } from "@vet-rounds/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Db } from "../db.ts"

const decodeCards = Schema.decodeUnknownEffect(Schema.Array(Card))

/** Published cards, as row level security allows the caller to see them (SPEC BAN-03, DEM-01). */
export class Bank extends Context.Service<
  Bank,
  {
    readonly full: (userId: string) => Effect.Effect<ReadonlyArray<Card>>
    readonly demo: Effect.Effect<ReadonlyArray<Card>>
  }
>()("vet-rounds/Bank") {
  static readonly layer = Layer.effect(
    Bank,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db
      const read = (userId: string | null, bank: "full" | "demo") =>
        db
          .asUser(userId, sql<{ content: unknown }>`select content from cards where bank = ${bank} and status = 'published' order by id`)
          .pipe(
            Effect.flatMap((rows) => decodeCards(rows.map((r) => r.content))),
            Effect.orDie,
          )
      return Bank.of({ full: (userId) => read(userId, "full"), demo: read(null, "demo") })
    }),
  )
}
