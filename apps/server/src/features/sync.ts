import { CpdRecord, CpdSession } from "@vet-rounds/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Db } from "../db.ts"

/*
 * Sessions and records, up and down (TECH-SPEC §9). Everything is idempotent:
 * a session or record already stored is never rewritten, except a record's
 * reflection, which the database only lets move forward in time (SPEC CPD-42).
 */

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString())
const ms = (value: unknown): number | null => (value === null || value === undefined ? null : new Date(value as string).getTime())

const SessionRow = Schema.Struct({ id: Schema.String, content: Schema.Unknown })
const RecordRow = Schema.Struct({
  session_id: Schema.String,
  content: Schema.Unknown,
  confirmed_at: Schema.Unknown,
  reflection: Schema.String,
  reflection_edited_at: Schema.Unknown,
})

export class Sync extends Context.Service<
  Sync,
  { readonly push: (userId: string, sessions: ReadonlyArray<CpdSession>) => Effect.Effect<ReadonlyArray<CpdSession>> }
>()("vet-rounds/Sync") {
  static readonly layer = Layer.effect(
    Sync,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db

      const write = (session: CpdSession) =>
        Effect.gen(function* () {
          const { records, ...head } = session
          yield* sql`insert into game_sessions (id, practice_id, started_at, content, updated_at)
                     values (${session.id}, app_practice_id(), ${iso(session.startedAt)}, ${JSON.stringify(head)}::jsonb, ${iso(session.updatedAt)})
                     on conflict (id) do nothing`
          // A session id already used by another practice is invisible here: skip its records.
          const mine = yield* sql`select 1 from game_sessions where id = ${session.id}`
          if (!mine.length) return
          for (const r of records) {
            const { reflection, reflectionEditedAt, confirmedAt, ...frozen } = r
            yield* sql`insert into records (record_id, session_id, practice_id, person_key, content, confirmed_at, reflection, reflection_edited_at)
                       values (${r.recordId}, ${session.id}, app_practice_id(), ${r.key}, ${JSON.stringify(frozen)}::jsonb, ${iso(confirmedAt)}, ${reflection}, ${iso(reflectionEditedAt)})
                       on conflict (record_id) do nothing`
            if (reflectionEditedAt !== null) {
              // Only records the caller may edit are touched; the trigger keeps the newest edit.
              yield* sql`update records set reflection = ${reflection}, reflection_edited_at = ${iso(reflectionEditedAt)}
                         where record_id = ${r.recordId}`
            }
          }
        })

      const read = Effect.gen(function* () {
        const sessions = yield* Effect.flatMap(sql`select id, content from game_sessions order by started_at desc`, Schema.decodeUnknownEffect(Schema.Array(SessionRow)))
        const records = yield* Effect.flatMap(
          sql`select session_id, content, confirmed_at, reflection, reflection_edited_at from records order by record_id`,
          Schema.decodeUnknownEffect(Schema.Array(RecordRow)),
        )
        const out: Array<CpdSession> = []
        for (const s of sessions) {
          const recs = records
            .filter((r) => r.session_id === s.id)
            .map((r) => ({ ...(r.content as object), confirmedAt: ms(r.confirmed_at), reflection: r.reflection, reflectionEditedAt: ms(r.reflection_edited_at) }))
          // A member sees only their own records (SPEC CPT-19); a session with none of theirs is not theirs to see.
          if (!recs.length) continue
          out.push(yield* Schema.decodeUnknownEffect(CpdSession)({ ...(s.content as object), records: yield* Schema.decodeUnknownEffect(Schema.Array(CpdRecord))(recs) }))
        }
        return out
      })

      const push = Effect.fn("Sync.push")(function* (userId: string, sessions: ReadonlyArray<CpdSession>) {
        return yield* db.asUser(
          userId,
          Effect.gen(function* () {
            for (const s of sessions) yield* write(s)
            return yield* read
          }),
        )
      }, Effect.orDie)

      return Sync.of({ push })
    }),
  )
}
