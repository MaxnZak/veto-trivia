import { Forbidden, type BankResponse } from "@vet-rounds/api"
import { Card } from "@vet-rounds/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Db } from "../db.ts"
import { Profiles } from "./me.ts"

const decodeCards = Schema.decodeUnknownEffect(Schema.Array(Card))
const VersionRow = Schema.Struct({ n: Schema.Number, at: Schema.Number, v: Schema.Number })

type BankName = "full" | "demo"

/**
 * Published cards, as row level security allows the caller to see them (SPEC BAN-03, DEM-01).
 *
 * The bank is about 2 MB and changes rarely: each request reads only its
 * version (a count over ~1 500 small rows). The device sends the version it
 * holds and gets the cards back only when they changed; the server keeps the
 * last bank it read, so a changed version is read from the database once.
 */
export class Bank extends Context.Service<
  Bank,
  {
    readonly full: (user: { readonly userId: string; readonly email: string }, held: string | undefined) => Effect.Effect<BankResponse, Forbidden>
    readonly demo: (held: string | undefined) => Effect.Effect<BankResponse>
  }
>()("vet-rounds/Bank") {
  static readonly layer = Layer.effect(
    Bank,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db
      const profiles = yield* Profiles
      const kept = new Map<BankName, { readonly version: string; readonly cards: ReadonlyArray<Card> }>()

      /** Inside the caller's transaction: the version, and the cards when the device does not hold them. */
      const answer = (bank: BankName, held: string | undefined) =>
        Effect.gen(function* () {
          const [row] = yield* Effect.flatMap(
            sql`select count(*)::float8 as n, coalesce(max(extract(epoch from updated_at) * 1000), 0)::float8 as at, coalesce(sum(version), 0)::float8 as v
                  from cards where bank = ${bank} and status = 'published'`,
            Schema.decodeUnknownEffect(Schema.Array(VersionRow)),
          )
          const version = row ? `${row.n}-${row.at}-${row.v}` : "0"
          if (held === version) return { version, cards: null }
          const cached = kept.get(bank)
          if (cached?.version === version) return { version, cards: cached.cards }
          const rows = yield* sql<{ content: unknown }>`select content from cards where bank = ${bank} and status = 'published' order by id`
          const cards = yield* decodeCards(rows.map((r) => r.content))
          kept.set(bank, { version, cards })
          return { version, cards }
        }).pipe(Effect.orDie)

      const full = Effect.fn("Bank.full")(function* (user: { readonly userId: string; readonly email: string }, held: string | undefined) {
        return yield* db
          .asUser(
            user.userId,
            Effect.gen(function* () {
              const me = yield* profiles.profile(user)
              if (!me.membership) return yield* new Forbidden({ message: "Create or join a practice first." })
              return yield* answer("full", held)
            }),
          )
          .pipe(Effect.catchTag("SqlError", Effect.die))
      })

      const demo = (held: string | undefined) => db.asUser(null, answer("demo", held)).pipe(Effect.orDie)

      return Bank.of({ full, demo })
    }),
  )
}
