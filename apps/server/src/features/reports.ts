import type { AuthUser, NewReport } from "@vet-rounds/api"
import { Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { Db } from "../db.ts"

/*
 * Players' reports on cards (SPEC ADM-50). The database function report_card
 * (report_cards, one call per batch) stamps who sent it and from which practice, and ignores a report already
 * received: the device may send the same one twice after a lost connection.
 */
export class Reports extends Context.Service<Reports, { readonly send: (user: AuthUser, reports: ReadonlyArray<NewReport>) => Effect.Effect<number> }>()("vet-rounds/Reports") {
  static readonly layer = Layer.effect(
    Reports,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db
      const send = Effect.fn("Reports.send")(function* (user: AuthUser, reports: ReadonlyArray<NewReport>) {
        if (!reports.length) return 0
        const json = JSON.stringify(reports.map((r) => ({ id: r.id, card_id: r.cardId, lang: r.lang, reason: r.reason, comment: r.comment, at: new Date(r.at).toISOString() })))
        const [row] = yield* db.asUser(user.userId, sql<{ stored: number }>`select report_cards(${json}::jsonb) as stored`)
        return row?.stored ?? 0
      }, Effect.orDie)
      return Reports.of({ send })
    }),
  )
}
