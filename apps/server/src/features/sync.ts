import { Forbidden, type AuthUser } from "@vet-rounds/api"
import { CpdRecord, CpdSession } from "@vet-rounds/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Db } from "../db.ts"
import { Profiles } from "./me.ts"

/*
 * Sessions and records, up and down (TECH-SPEC §9). Everything is idempotent:
 * a session or record already stored is never rewritten, except a record's
 * reflection, which the database only lets move forward in time (SPEC CPD-42).
 *
 * Down, only sessions with a record changed since the device's last sync come
 * back, each with every record the caller may read. The cursor handed back is
 * a little in the past: a write still in flight when this one read is sent
 * again next time rather than missed, and the device merges duplicates.
 */

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString())
const ms = (value: unknown): number | null => (value === null || value === undefined ? null : new Date(value as string).getTime())

/** How far back the next sync looks before this one's read: longer than any sync transaction. */
const OVERLAP_MS = 5 * 60_000

const SessionRow = Schema.Struct({ id: Schema.String, content: Schema.Unknown })
const RecordRow = Schema.Struct({
  session_id: Schema.String,
  content: Schema.Unknown,
  confirmed_at: Schema.Unknown,
  reflection: Schema.String,
  reflection_edited_at: Schema.Unknown,
})
const NowRow = Schema.Struct({ now: Schema.Number })

export class Sync extends Context.Service<
  Sync,
  {
    readonly push: (
      user: AuthUser,
      sessions: ReadonlyArray<CpdSession>,
      since: number | null,
    ) => Effect.Effect<{ readonly sessions: ReadonlyArray<CpdSession>; readonly cursor: number }, Forbidden>
  }
>()("vet-rounds/Sync") {
  static readonly layer = Layer.effect(
    Sync,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db
      const profiles = yield* Profiles

      /** Every session sent, in three statements whatever their number. */
      const write = (sessions: ReadonlyArray<CpdSession>) =>
        Effect.gen(function* () {
          if (!sessions.length) return
          const heads = sessions.map(({ records: _records, ...head }) => ({ id: head.id, started_at: iso(head.startedAt), updated_at: iso(head.updatedAt), content: head }))
          const records = sessions.flatMap((s) =>
            s.records.map(({ reflection, reflectionEditedAt, confirmedAt, ...frozen }) => ({
              record_id: frozen.recordId,
              session_id: s.id,
              person_key: frozen.key,
              content: frozen,
              confirmed_at: iso(confirmedAt),
              reflection,
              reflection_edited_at: iso(reflectionEditedAt),
            })),
          )
          yield* sql`insert into game_sessions (id, practice_id, started_at, content, updated_at)
                     select s.id, app_practice_id(), s.started_at, s.content, s.updated_at
                       from jsonb_to_recordset(${JSON.stringify(heads)}::jsonb) as s(id text, started_at timestamptz, updated_at timestamptz, content jsonb)
                     on conflict (id) do nothing`
          if (!records.length) return
          const json = JSON.stringify(records)
          // Through store_record: a member who hosted the game may write records they cannot read (see the migration).
          // It skips a session id already used by another practice.
          yield* sql`select store_record(r.record_id, r.session_id, r.person_key, r.content, r.confirmed_at, r.reflection, r.reflection_edited_at)
                       from jsonb_to_recordset(${json}::jsonb)
                         as r(record_id text, session_id text, person_key text, content jsonb, confirmed_at timestamptz, reflection text, reflection_edited_at timestamptz)`
          // Only records the caller may edit are touched; the trigger keeps the newest edit.
          yield* sql`update records set reflection = r.reflection, reflection_edited_at = r.reflection_edited_at
                       from jsonb_to_recordset(${json}::jsonb) as r(record_id text, reflection text, reflection_edited_at timestamptz)
                      where records.record_id = r.record_id and r.reflection_edited_at is not null`
        })

      const read = (since: number | null) =>
        Effect.gen(function* () {
          const [clock] = yield* Effect.flatMap(sql`select (extract(epoch from now()) * 1000)::float8 as now`, Schema.decodeUnknownEffect(Schema.Array(NowRow)))
          const changed = since === null ? sql.literal("true") : sql`session_id in (select session_id from records where changed_at > ${iso(since)}::timestamptz)`
          const records = yield* Effect.flatMap(
            sql`select session_id, content, confirmed_at, reflection, reflection_edited_at from records where ${changed} order by record_id`,
            Schema.decodeUnknownEffect(Schema.Array(RecordRow)),
          )
          const bySession = new Map<string, Array<unknown>>()
          for (const r of records) {
            const list = bySession.get(r.session_id) ?? []
            list.push({ ...(r.content as object), confirmedAt: ms(r.confirmed_at), reflection: r.reflection, reflectionEditedAt: ms(r.reflection_edited_at) })
            bySession.set(r.session_id, list)
          }
          // A member sees only their own records (SPEC CPT-19); a session with none of theirs is not theirs to see.
          const ids = [...bySession.keys()]
          const sessions = ids.length
            ? yield* Effect.flatMap(
                sql`select id, content from game_sessions where id in ${sql.in(ids)} order by started_at desc`,
                Schema.decodeUnknownEffect(Schema.Array(SessionRow)),
              )
            : []
          const out: Array<CpdSession> = []
          for (const s of sessions) {
            const recs = yield* Schema.decodeUnknownEffect(Schema.Array(CpdRecord))(bySession.get(s.id) ?? [])
            out.push(yield* Schema.decodeUnknownEffect(CpdSession)({ ...(s.content as object), records: recs }))
          }
          return { sessions: out, cursor: (clock?.now ?? 0) - OVERLAP_MS }
        })

      const push = Effect.fn("Sync.push")(function* (user: AuthUser, sessions: ReadonlyArray<CpdSession>, since: number | null) {
        return yield* db
          .asUser(
            user.userId,
            Effect.gen(function* () {
              const me = yield* profiles.profile(user)
              if (!me.membership) return yield* new Forbidden({ message: "Create or join a practice first." })
              yield* write(sessions)
              return yield* read(since)
            }),
          )
          .pipe(
            Effect.catchTag("SqlError", Effect.die),
            Effect.catchTag("SchemaError", Effect.die),
          )
      })

      return Sync.of({ push })
    }),
  )
}
