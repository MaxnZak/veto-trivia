import type { CpdRecord, CpdSession, Locale } from "@vet-rounds/domain"
import { t } from "./messages.ts"
import { zoned } from "./zoned.ts"

/* The practice manager's view (SPEC §7.7) and the honest footer (§7.8). */

export interface PersonSummary {
  readonly key: string
  /** The most recent spelling of the name. */
  readonly name: string
  readonly sessions: number
  /** Person-hours: the sum of the sessions' hours, never re-derived. */
  readonly hours: number
  readonly faced: number
  readonly correct: number
  /** Records the person never confirmed themselves (SPEC CPD-52 alert). */
  readonly unconfirmed: number
  readonly outcomes: number
  readonly lastAttended: number
}

/** Which sessions to include, and the practice's clock to read them on. */
export interface Period {
  /** The practice's IANA time zone, e.g. "Europe/Paris". */
  readonly timeZone: string
  /** A calendar year in that zone, or null for every year. */
  readonly year?: number | null
}

const inYear = (s: CpdSession, period: Period) => period.year == null || zoned(s.startedAt, period.timeZone).year === period.year

/** Every calendar year with a session, newest first (SPEC CPD-51). */
export const years = (sessions: ReadonlyArray<CpdSession>, timeZone: string): Array<number> =>
  [...new Set(sessions.map((s) => zoned(s.startedAt, timeZone).year))].sort((a, b) => b - a)

/** Hours per person, sorted by hours then name (SPEC CPD-52). */
export const people = (sessions: ReadonlyArray<CpdSession>, period: Period): Array<PersonSummary> => {
  const map = new Map<string, PersonSummary & { readonly outcomeKeys: Set<string> }>()
  const ordered = [...sessions].filter((s) => inYear(s, period)).sort((a, b) => a.startedAt - b.startedAt)
  for (const s of ordered) {
    for (const r of s.records) {
      const prev = map.get(r.key)
      const outcomeKeys = prev?.outcomeKeys ?? new Set<string>()
      for (const o of r.outcomes) outcomeKeys.add(`${o.discipline}/${o.difficulty}`)
      map.set(r.key, {
        key: r.key,
        name: r.name,
        sessions: (prev?.sessions ?? 0) + 1,
        hours: (prev?.hours ?? 0) + s.hours,
        faced: (prev?.faced ?? 0) + r.faced,
        correct: (prev?.correct ?? 0) + r.correct,
        unconfirmed: (prev?.unconfirmed ?? 0) + (r.confirmedAt === null ? 1 : 0),
        outcomes: outcomeKeys.size,
        lastAttended: Math.max(prev?.lastAttended ?? 0, s.startedAt),
        outcomeKeys,
      })
    }
  }
  return [...map.values()]
    .map(({ outcomeKeys: _unused, ...p }) => ({ ...p, hours: Math.round(p.hours * 100) / 100 }))
    .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name))
}

/** Every record a person holds, newest first: their personal CPD pack (SPEC CPD-56). */
export const recordsOf = (sessions: ReadonlyArray<CpdSession>, key: string): Array<{ session: CpdSession; record: CpdRecord }> =>
  [...sessions]
    .sort((a, b) => b.startedAt - a.startedAt)
    .flatMap((session) => session.records.filter((r) => r.key === key).map((record) => ({ session, record })))

/** The footer of every record. An unconfirmed record says so in its own first line (SPEC §7.8). */
export const footer = (lang: Locale, confirmed: boolean): Array<string> => [
  t(lang, confirmed ? "footer.attested" : "footer.unattested"),
  t(lang, "footer.limits"),
  t(lang, "footer.responsibility"),
]

const CSV_HEAD = [
  "Record ID", "Session ID", "Date", "Start", "End", "Hours", "Participant", "Attendance confirmed", "Confirmed at",
  "Activity", "Questions faced", "Answered correctly", "Disciplines covered", "Learning outcomes engaged",
  "Reflection recorded", "Record issued",
] as const

const cell = (v: string | number): string => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const iso = (at: number) => new Date(at).toISOString()
const DISCIPLINE_LABEL = { cardio: "Cardiology", neuro: "Neurology", infect: "Infectious Disease", git: "Gastro-Intestinal", nephro: "Nephrology", endo: "Endocrinology", emergency: "Emergency" } as const

/**
 * One row per participant per session, CRLF, columns of SPEC CPD-57.
 * Date, Start and End are read on the practice's clock; "Confirmed at" and
 * "Record issued" are full ISO timestamps in UTC, unambiguous for an auditor.
 */
export const toCsv = (sessions: ReadonlyArray<CpdSession>, period: Period): string => {
  const rows: Array<ReadonlyArray<string | number>> = [CSV_HEAD]
  for (const s of [...sessions].filter((x) => inYear(x, period)).sort((a, b) => b.startedAt - a.startedAt)) {
    for (const r of s.records) {
      const start = zoned(s.startedAt, period.timeZone)
      rows.push([
        r.recordId, s.id, start.date, start.time, zoned(s.endedAt, period.timeZone).time, s.hours,
        r.name, r.confirmedAt === null ? "no" : "yes", r.confirmedAt === null ? "" : iso(r.confirmedAt),
        `The Vet Rounds — ${s.challenge.name}`, r.faced, r.correct,
        r.byDiscipline.map((d) => DISCIPLINE_LABEL[d.discipline]).join("; "), r.outcomes.length,
        r.reflection.trim() ? "yes" : "no", iso(s.issuedAt),
      ])
    }
  }
  return `${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`
}
