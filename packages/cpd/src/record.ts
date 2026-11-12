import {
  DIFFICULTIES,
  DISCIPLINES,
  POINTS,
  type CpdRecord,
  type CpdSession,
  type GameState,
  type HistoryEntry,
  type Locale,
  type Miss,
} from "@vet-rounds/domain"
import { outcomesCovered } from "./outcomes.ts"
import { reflectionDraft } from "./reflection.ts"
import { topicOf } from "./topic.ts"

/** The text a card was shown with, in the session's language. */
export type CardText = (cardId: string) => { readonly question: string; readonly answer: string } | null

export interface BuildInput {
  /** playerId → time the participant confirmed their own attendance (SPEC CPD-10). */
  readonly confirmations: Readonly<Record<string, number>>
  readonly cardText: CardText
  readonly lang: Locale
  /** Issue time; also the end time if the game was never ended. */
  readonly now: number
}

const QUARTER_HOUR = 15 * 60_000

/** Elapsed hours to the nearest quarter: 0 under a minute, never less than 0.25 above (SPEC CPD-22). */
export const hoursOf = (ms: number): number => (ms < 60_000 ? 0 : Math.max(0.25, Math.round(ms / QUARTER_HOUR) / 4))

const pad2 = (n: number) => String(n).padStart(2, "0")

const tally = (history: ReadonlyArray<HistoryEntry>) => {
  const byDiscipline = DISCIPLINES.flatMap((discipline) => {
    const hs = history.filter((h) => h.discipline === discipline)
    if (!hs.length) return []
    const won = hs.filter((h) => h.outcome === "correct")
    return [{ discipline, faced: hs.length, correct: won.length, points: won.reduce((s, h) => s + h.points, 0) }]
  })
  const byBand = DIFFICULTIES.flatMap((difficulty) => {
    const hs = history.filter((h) => h.difficulty === difficulty)
    return hs.length ? [{ difficulty, faced: hs.length, correct: hs.filter((h) => h.outcome === "correct").length }] : []
  })
  const grid = DISCIPLINES.flatMap((discipline) =>
    DIFFICULTIES.flatMap((difficulty) => {
      const hs = history.filter((h) => h.discipline === discipline && h.difficulty === difficulty)
      return hs.length ? [{ discipline, difficulty, faced: hs.length, correct: hs.filter((h) => h.outcome === "correct").length }] : []
    }),
  )
  return { byDiscipline, byBand, grid }
}

/**
 * Turn a finished game into one record per participant (SPEC §7). Nothing is
 * invented: every figure comes from the engine's history. A participant who did
 * not confirm still gets a record, marked unconfirmed (SPEC CPD-12).
 */
export const buildSession = (state: GameState, input: BuildInput): CpdSession => {
  const endedAt = state.session.endedAt ?? input.now
  const durationMs = Math.max(0, endedAt - state.session.startedAt)
  const minutes = Math.round(durationMs / 60_000)
  const winner = state.players.find((p) => p.id === state.winnerId)

  const records: Array<CpdRecord> = state.players.map((p) => {
    const t = tally(p.history)
    const textOf = (h: HistoryEntry) => input.cardText(h.cardId) ?? { question: h.cardId, answer: "" }
    const misses: Array<Miss> = p.history
      .filter((h) => h.outcome === "missed")
      .map((h) => {
        const text = textOf(h)
        return { cardId: h.cardId, question: text.question, answer: text.answer, topic: topicOf(text.question), discipline: h.discipline, difficulty: h.difficulty, role: h.role }
      })
    const faced = p.history.length
    const correct = p.history.filter((h) => h.outcome === "correct").length
    return {
      recordId: `${state.session.id}-${pad2(p.seat + 1)}`,
      seat: p.seat,
      name: p.name,
      key: p.key,
      confirmedAt: input.confirmations[p.id] ?? null,
      faced,
      correct,
      points: p.cards.reduce((s, c) => s + POINTS[c.difficulty], 0),
      byDiscipline: t.byDiscipline,
      byBand: t.byBand,
      grid: t.grid,
      outcomes: outcomesCovered(p.history),
      misses,
      reflection: reflectionDraft({
        lang: input.lang,
        challengeName: state.challenge.name,
        minutes,
        players: state.players.length,
        startedAt: state.session.startedAt,
        faced,
        correct,
        byDiscipline: t.byDiscipline,
        corrects: p.history.filter((h) => h.outcome === "correct").map((h) => ({ question: textOf(h).question, difficulty: h.difficulty })),
        misses,
      }),
      reflectionEditedAt: null,
    }
  })

  return {
    id: state.session.id,
    startedAt: state.session.startedAt,
    endedAt,
    durationMs,
    minutes,
    hours: hoursOf(durationMs),
    issuedAt: input.now,
    updatedAt: input.now,
    lang: input.lang,
    challenge: { id: state.challenge.id, name: state.challenge.name },
    questions: state.players.reduce((n, p) => n + p.history.length, 0),
    players: state.players.length,
    winner: winner?.name ?? null,
    records,
  }
}

/** The only change a record accepts after issue (SPEC CPD-31). */
export const editReflection = (session: CpdSession, recordId: string, text: string, now: number): CpdSession => ({
  ...session,
  updatedAt: now,
  records: session.records.map((r) => (r.recordId === recordId && r.reflection !== text ? { ...r, reflection: text, reflectionEditedAt: now } : r)),
})

/** Two copies of one record: the newest reflection edit wins, everything else is immutable (SPEC CPD-42). */
export const mergeRecord = (a: CpdRecord, b: CpdRecord): CpdRecord => ((b.reflectionEditedAt ?? 0) > (a.reflectionEditedAt ?? 0) ? { ...a, reflection: b.reflection, reflectionEditedAt: b.reflectionEditedAt } : a)
