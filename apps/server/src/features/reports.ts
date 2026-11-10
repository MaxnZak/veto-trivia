import type { AuthUser, NewReport } from "@vet-rounds/api"
import { Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { Db } from "../db.ts"

/*
 * Players' reports on cards (SPEC ADM-50). The database function report_card
 * stamps who sent it and from which practice, and ignores a report already
 * received: the device may send the same one twice after a lost connection.
 */
export class Reports extends Context.Service<Reports, { readonly send: (user: AuthUser, reports: ReadonlyArray<NewReport>) => Effect.Effect<number> }>()("vet-rounds/Reports") {
  static readonly layer = Layer.effect(
    Reports,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db
      const send = Effect.fn("Reports.send")(function* (user: AuthUser, reports: ReadonlyArray<NewReport>) {
        let stored = 0
        for (const r of reports) {
          const [row] = yield* db.asUser(
            user.userId,
            sql<{ stored: boolean }>`select report_card(${r.id}::uuid, ${r.cardId}, ${r.lang}, ${r.reason}, ${r.comment}, ${new Date(r.at).toISOString()}::timestamptz) as stored`,
          )
          if (row?.stored) stored++
        }
        return stored
      }, Effect.orDie)
      return Reports.of({ send })
    }),
  )
}
