import { CardInvalid, Conflict, Forbidden, NotFound, type AdminCard, type AuthUser, type CardReport, type CardStats, type CardVersion, type SaveCard, type UpdateCard } from "@vet-rounds/api"
import { BankName, Card, CardStatus, CardTally, englishMeaningChanged, Locale, ReportReason, ReportStatus, cardIssues, draftToCard, idPrefix, nextCardId, staleTranslations, type CardDraft } from "@vet-rounds/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { Db } from "../db.ts"
import { Profiles } from "./me.ts"

/*
 * The card bank, edited by administrators (SPEC §6.4). The rules of a valid
 * card come from @vet-rounds/domain, shared with the form. The database keeps
 * every earlier version (trigger cards_keep_version) and lets only
 * administrators write (row level security).
 */

const CardRow = Schema.Struct({
  id: Schema.String,
  bank: BankName,
  status: CardStatus,
  version: Schema.Int,
  content: Card,
  updated_at: Schema.Number,
  updated_by: Schema.NullOr(Schema.String),
  stats_version: Schema.Int,
})
const VersionRow = Schema.Struct({
  version: Schema.Int,
  bank: BankName,
  status: CardStatus,
  content: Card,
  edited_at: Schema.Number,
  edited_by: Schema.NullOr(Schema.String),
})

const ReportRow = Schema.Struct({
  id: Schema.String,
  card_id: Schema.String,
  card_version: Schema.Int,
  lang: Locale,
  reason: ReportReason,
  comment: Schema.NullOr(Schema.String),
  reporter_name: Schema.NullOr(Schema.String),
  practice_name: Schema.NullOr(Schema.String),
  created_at: Schema.Number,
  status: ReportStatus,
  handled_by: Schema.NullOr(Schema.String),
  handled_at: Schema.NullOr(Schema.Number),
})
const toReport = (r: typeof ReportRow.Type): CardReport => ({
  id: r.id,
  cardId: r.card_id,
  cardVersion: r.card_version,
  lang: r.lang,
  reason: r.reason,
  comment: r.comment,
  reporterName: r.reporter_name,
  practiceName: r.practice_name,
  createdAt: r.created_at,
  status: r.status,
  handledBy: r.handled_by,
  handledAt: r.handled_at,
})

const toAdminCard = (r: typeof CardRow.Type): AdminCard => ({ card: r.content, bank: r.bank, status: r.status, version: r.version, statsVersion: r.stats_version, updatedAt: r.updated_at, updatedBy: r.updated_by })

const invalid = (draft: CardDraft) => {
  const issues = cardIssues(draft)
  return issues.length ? Effect.fail(new CardInvalid({ message: "This card cannot be saved yet.", issues })) : Effect.void
}

export class Admin extends Context.Service<
  Admin,
  {
    readonly cards: (user: AuthUser) => Effect.Effect<ReadonlyArray<AdminCard>, Forbidden>
    readonly create: (user: AuthUser, input: SaveCard) => Effect.Effect<AdminCard, Forbidden | CardInvalid>
    readonly update: (user: AuthUser, id: string, input: UpdateCard) => Effect.Effect<AdminCard, Forbidden | NotFound | Conflict | CardInvalid>
    readonly setStatus: (user: AuthUser, id: string, input: { readonly status: CardStatus; readonly version: number }) => Effect.Effect<AdminCard, Forbidden | NotFound | Conflict>
    readonly history: (user: AuthUser, id: string) => Effect.Effect<ReadonlyArray<CardVersion>, Forbidden | NotFound>
    readonly revert: (user: AuthUser, id: string, input: { readonly to: number; readonly version: number }) => Effect.Effect<AdminCard, Forbidden | NotFound | Conflict>
    readonly stats: (user: AuthUser) => Effect.Effect<ReadonlyArray<CardStats>, Forbidden>
    /** Fails unless the caller is an administrator (SPEC ADM-01). */
    readonly requireAdmin: (user: AuthUser) => Effect.Effect<void, Forbidden>
    readonly reports: (user: AuthUser) => Effect.Effect<ReadonlyArray<CardReport>, Forbidden>
    readonly setReportStatus: (user: AuthUser, id: string, status: ReportStatus) => Effect.Effect<CardReport, Forbidden | NotFound>
  }
>()("vet-rounds/Admin") {
  static readonly layer = Layer.effect(
    Admin,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db
      const profiles = yield* Profiles

      const requireAdmin = (user: AuthUser) =>
        Effect.flatMap(profiles.me(user), (me) => (me.isAdmin ? Effect.void : Effect.fail(new Forbidden({ message: "Administrators only." }))))

      const ms = (column: string) => sql.literal(`(extract(epoch from ${column}) * 1000)::float8`)
      const cardColumns = sql.literal(`id, bank, status, version, content, (extract(epoch from updated_at) * 1000)::float8 as updated_at, updated_by, stats_version`)

      /** Run as the administrator; rows decoded, database failures are defects. */
      const asAdmin = <A, E>(user: AuthUser, effect: Effect.Effect<A, E>) => db.asUser(user.userId, effect).pipe(Effect.catchTag("SqlError", (e) => Effect.die(e)))
      const decodeCards = (rows: ReadonlyArray<unknown>) => Effect.orDie(Schema.decodeUnknownEffect(Schema.Array(CardRow))(rows))

      const current = (id: string) => Effect.flatMap(sql`select ${cardColumns} from cards where id = ${id}`, decodeCards)

      /** Write the next version, only if nobody saved in between (optimistic lock). */
      /** Write the next version. A new English wording starts the card's calibration again (SPEC ADM-27). */
      const writeNext = (user: AuthUser, id: string, expected: number, fields: { readonly card: Card; readonly bank: string; readonly status: string; readonly before: Card }) =>
        Effect.gen(function* () {
          const bump = englishMeaningChanged(fields.before, fields.card) ? 1 : 0
          const [row] = yield* Effect.flatMap(
            sql`update cards set content = ${JSON.stringify(fields.card)}::jsonb, bank = ${fields.bank}, status = ${fields.status},
                       version = version + 1, stats_version = stats_version + ${bump}, updated_at = now(), updated_by = ${user.email}
                 where id = ${id} and version = ${expected}
                 returning ${cardColumns}`,
            decodeCards,
          )
          if (!row) return yield* new Conflict({ message: "Someone else saved this card meanwhile. Reload it to see their change." })
          return toAdminCard(row)
        })

      /** The card, checked to exist and to be at the version the edit started from. */
      const startingFrom = (id: string, version: number) =>
        Effect.gen(function* () {
          const [row] = yield* current(id)
          if (!row) return yield* new NotFound({ message: "No such card." })
          if (row.version !== version) return yield* new Conflict({ message: "Someone else saved this card meanwhile. Reload it to see their change." })
          return row
        })

      const cards = Effect.fn("Admin.cards")(function* (user: AuthUser) {
        yield* requireAdmin(user)
        const rows = yield* asAdmin(user, Effect.flatMap(sql`select ${cardColumns} from cards order by id`, decodeCards))
        return rows.map(toAdminCard)
      })

      const create = Effect.fn("Admin.create")(function* (user: AuthUser, input: SaveCard) {
        yield* requireAdmin(user)
        yield* invalid(input.draft)
        return yield* asAdmin(
          user,
          Effect.gen(function* () {
            // One new id at a time, so two admins creating at once never get the same.
            yield* sql`select pg_advisory_xact_lock(hashtext('vet-rounds:new-card-id'))`
            const prefix = idPrefix(input.draft)
            const ids = yield* sql<{ id: string }>`select id from cards where id like ${`${prefix}-%`}`
            const card = draftToCard(nextCardId(prefix, ids.map((r) => r.id)), input.draft)
            const [row] = yield* Effect.flatMap(
              sql`insert into cards (id, bank, status, content, updated_by)
                  values (${card.id}, ${input.draft.bank}, ${input.status}, ${JSON.stringify(card)}::jsonb, ${user.email})
                  returning ${cardColumns}`,
              decodeCards,
            )
            if (!row) return yield* Effect.die(new Error("card insert returned nothing"))
            return toAdminCard(row)
          }),
        )
      })

      const update = Effect.fn("Admin.update")(function* (user: AuthUser, id: string, input: UpdateCard) {
        yield* requireAdmin(user)
        yield* invalid(input.draft)
        return yield* asAdmin(
          user,
          Effect.gen(function* () {
            const before = yield* startingFrom(id, input.version)
            const card = staleTranslations(before.content, draftToCard(id, input.draft))
            return yield* writeNext(user, id, input.version, { card, bank: input.draft.bank, status: input.status, before: before.content })
          }),
        )
      })

      const setStatus = Effect.fn("Admin.setStatus")(function* (user: AuthUser, id: string, input: { readonly status: CardStatus; readonly version: number }) {
        yield* requireAdmin(user)
        return yield* asAdmin(
          user,
          Effect.gen(function* () {
            const before = yield* startingFrom(id, input.version)
            return yield* writeNext(user, id, input.version, { card: before.content, bank: before.bank, status: input.status, before: before.content })
          }),
        )
      })

      const history = Effect.fn("Admin.history")(function* (user: AuthUser, id: string) {
        yield* requireAdmin(user)
        return yield* asAdmin(
          user,
          Effect.gen(function* () {
            if (!(yield* current(id)).length) return yield* new NotFound({ message: "No such card." })
            const rows = yield* Effect.flatMap(
              sql`select version, bank, status, content, ${ms("edited_at")} as edited_at, edited_by
                    from card_versions where card_id = ${id} order by version desc`,
              (r) => Effect.orDie(Schema.decodeUnknownEffect(Schema.Array(VersionRow))(r)),
            )
            return rows.map((r) => ({ version: r.version, bank: r.bank, status: r.status, card: r.content, editedAt: r.edited_at, editedBy: r.edited_by }))
          }),
        )
      })

      /** Bring back an earlier content as a new version; the status stays as it is now (SPEC ADM-27). */
      const revert = Effect.fn("Admin.revert")(function* (user: AuthUser, id: string, input: { readonly to: number; readonly version: number }) {
        yield* requireAdmin(user)
        return yield* asAdmin(
          user,
          Effect.gen(function* () {
            const before = yield* startingFrom(id, input.version)
            const [old] = yield* Effect.flatMap(sql`select version, bank, status, content, ${ms("edited_at")} as edited_at, edited_by from card_versions where card_id = ${id} and version = ${input.to}`, (r) =>
              Effect.orDie(Schema.decodeUnknownEffect(Schema.Array(VersionRow))(r)),
            )
            if (!old) return yield* new NotFound({ message: "No such version of this card." })
            return yield* writeNext(user, id, input.version, { card: old.content, bank: old.bank, status: before.status, before: before.content })
          }),
        )
      })

      const reportColumns = sql.literal(`id::text, card_id, card_version, lang, reason, comment, reporter_name, practice_name,
        (extract(epoch from created_at) * 1000)::float8 as created_at, status, handled_by, (extract(epoch from handled_at) * 1000)::float8 as handled_at`)
      const decodeReports = (rows: ReadonlyArray<unknown>) => Effect.orDie(Schema.decodeUnknownEffect(Schema.Array(ReportRow))(rows))

      /** The inbox, newest first (SPEC ADM-51). */
      const reports = Effect.fn("Admin.reports")(function* (user: AuthUser) {
        yield* requireAdmin(user)
        const rows = yield* asAdmin(user, Effect.flatMap(sql`select ${reportColumns} from card_reports order by created_at desc`, decodeReports))
        return rows.map(toReport)
      })

      /** Move a report along; the admin who did it is kept, and reopening clears it (SPEC ADM-54). */
      const setReportStatus = Effect.fn("Admin.setReportStatus")(function* (user: AuthUser, id: string, status: ReportStatus) {
        yield* requireAdmin(user)
        const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        const handled = status !== "new"
        const [row] = UUID.test(id)
          ? yield* asAdmin(
              user,
              Effect.flatMap(
                sql`update card_reports set status = ${status}, handled_by = ${handled ? user.email : null}, handled_at = ${handled ? sql.literal("now()") : null}
                     where id = ${id} returning ${reportColumns}`,
                decodeReports,
              ),
            )
          : []
        if (!row) return yield* new NotFound({ message: "No such report." })
        return toReport(row)
      })

      const StatsRow = Schema.Struct({ card_id: Schema.String, stats_version: Schema.Int, draws: Schema.Int, escapes: Schema.Int, answers: Schema.Int, correct: Schema.Int, steals: Schema.Int, steals_correct: Schema.Int })

      /** Every card's totals, every stats version (SPEC ADM-19). */
      const stats = Effect.fn("Admin.stats")(function* (user: AuthUser) {
        yield* requireAdmin(user)
        const rows = yield* asAdmin(
          user,
          Effect.flatMap(sql`select card_id, stats_version, draws, escapes, answers, correct, steals, steals_correct from card_stats order by card_id, stats_version`, (r) =>
            Effect.orDie(Schema.decodeUnknownEffect(Schema.Array(StatsRow))(r)),
          ),
        )
        return rows.map((r) => ({
          cardId: r.card_id,
          statsVersion: r.stats_version,
          ...CardTally.make({ draws: r.draws, escapes: r.escapes, answers: r.answers, correct: r.correct, steals: r.steals, stealsCorrect: r.steals_correct }),
        }))
      })

      return Admin.of({ cards, create, update, setStatus, history, revert, stats, reports, setReportStatus, requireAdmin })
    }),
  )
}
