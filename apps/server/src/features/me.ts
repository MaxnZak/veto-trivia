import { Conflict, type AuthUser, type CreatePractice, type Me } from "@vet-rounds/api"
import { defaultTimeZone, personKey } from "@vet-rounds/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Db } from "../db.ts"

const Row = Schema.Struct({
  practice_id: Schema.String,
  practice_name: Schema.String,
  country: Schema.String,
  time_zone: Schema.String,
  role: Schema.Literals(["owner", "member"]),
  display_name: Schema.String,
  closing_at: Schema.NullOr(Schema.Number),
})

export class Profiles extends Context.Service<
  Profiles,
  {
    readonly me: (user: AuthUser) => Effect.Effect<Me>
    /** The same, inside a transaction already opened with Db.asUser for this user. */
    readonly profile: (user: AuthUser) => Effect.Effect<Me>
    readonly createPractice: (user: AuthUser, input: CreatePractice) => Effect.Effect<Me, Conflict>
    /** The Google identity and the membership go; the records stay with the practice under their name. */
    readonly deleteAccount: (user: AuthUser) => Effect.Effect<{ readonly status: "deleted" | "close_practice_first" }>
  }
>()("vet-rounds/Profiles") {
  static readonly layer = Layer.effect(
    Profiles,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db

      /** Who is asking, in one query: run inside the caller's own transaction, so a handler can do its work in the same one. */
      const profile = (user: AuthUser) =>
        Effect.gen(function* () {
          const [found] = yield* sql`select app_is_admin() as admin, m.practice_id, p.name as practice_name, p.country, p.time_zone, m.role, m.display_name,
                       (extract(epoch from p.deletion_due_at) * 1000)::float8 as closing_at
                  from (select 1) one
                  left join (memberships m join practices p on p.id = m.practice_id) on m.user_id = app_user_id()`
          const row = found && found["practice_id"] !== null ? yield* Schema.decodeUnknownEffect(Row)(found) : null
          return {
            userId: user.userId,
            email: user.email,
            isAdmin: found?.["admin"] === true,
            membership: row && {
              practiceId: row.practice_id,
              practiceName: row.practice_name,
              country: row.country,
              timeZone: row.time_zone,
              role: row.role,
              displayName: row.display_name,
              closingAt: row.closing_at,
            },
          } satisfies Me
        }).pipe(Effect.orDie)

      const me = Effect.fn("Profiles.me")(function* (user: AuthUser) {
        return yield* db.asUser(user.userId, profile(user)).pipe(Effect.orDie)
      })

      const createPractice = Effect.fn("Profiles.createPractice")(function* (user: AuthUser, input: CreatePractice) {
        const current = yield* me(user)
        if (current.membership) return yield* new Conflict({ message: "You already belong to a practice." })
        const displayName = input.displayName.trim()
        yield* db
          .asUser(
            user.userId,
            sql`select create_practice(${input.name.trim()}, ${input.country}, ${input.timeZone ?? defaultTimeZone(input.country)}, ${displayName}, ${personKey(displayName)})`,
          )
          .pipe(Effect.orDie)
        return yield* me(user)
      })

      const deleteAccount = Effect.fn("Profiles.deleteAccount")(function* (user: AuthUser) {
        const [row] = yield* db.asUser(user.userId, sql<{ status: string }>`select delete_my_account() as status`).pipe(Effect.orDie)
        return { status: row?.status === "deleted" ? ("deleted" as const) : ("close_practice_first" as const) }
      })

      return Profiles.of({ me, profile, createPractice, deleteAccount })
    }),
  )
}
