import { Schema } from "effect"
import { Locale } from "./card.ts"
import { Difficulty } from "./difficulty.ts"
import { Discipline } from "./discipline.ts"
import { Role } from "./game.ts"

/*
 * A CPD session and its records (SPEC §7). Every block of a record is stored,
 * so a record reopened on any device reads exactly as issued (fix for SPEC B1).
 * Only `reflection` and `reflectionEditedAt` may change after issue.
 */

export const Tally = Schema.Struct({ faced: Schema.Int, correct: Schema.Int })
export type Tally = typeof Tally.Type

export const GridCell = Schema.Struct({ discipline: Discipline, difficulty: Difficulty, faced: Schema.Int, correct: Schema.Int })
export type GridCell = typeof GridCell.Type

export const OutcomeRef = Schema.Struct({ discipline: Discipline, difficulty: Difficulty })
export type OutcomeRef = typeof OutcomeRef.Type

/** A card the participant did not answer correctly, with the text shown that night (SPEC CPD-02). */
export const Miss = Schema.Struct({
  cardId: Schema.String,
  question: Schema.String,
  answer: Schema.String,
  /** The question cut down to its subject, for the reflection. */
  topic: Schema.String,
  discipline: Discipline,
  difficulty: Difficulty,
  role: Role,
})
export type Miss = typeof Miss.Type

export const CpdRecord = Schema.Struct({
  /** <session id>-NN, NN being the seat (SPEC CPD-21). */
  recordId: Schema.String,
  seat: Schema.Int,
  name: Schema.String,
  key: Schema.String,
  confirmedAt: Schema.NullOr(Schema.Number),
  faced: Schema.Int,
  correct: Schema.Int,
  points: Schema.Int,
  byDiscipline: Schema.Array(Schema.Struct({ discipline: Discipline, faced: Schema.Int, correct: Schema.Int, points: Schema.Int })),
  byBand: Schema.Array(Schema.Struct({ difficulty: Difficulty, faced: Schema.Int, correct: Schema.Int })),
  grid: Schema.Array(GridCell),
  outcomes: Schema.Array(OutcomeRef),
  misses: Schema.Array(Miss),
  /** Editable first-person draft (SPEC §7.6). */
  reflection: Schema.String,
  reflectionEditedAt: Schema.NullOr(Schema.Number),
})
export type CpdRecord = typeof CpdRecord.Type

export const CpdSession = Schema.Struct({
  id: Schema.String,
  startedAt: Schema.Number,
  endedAt: Schema.Number,
  durationMs: Schema.Number,
  minutes: Schema.Int,
  /** Elapsed time to the nearest quarter hour (SPEC CPD-22). */
  hours: Schema.Number,
  issuedAt: Schema.Number,
  updatedAt: Schema.Number,
  /** Language the records were generated in; the reflection is never rewritten in another (SPEC CPD-34). */
  lang: Locale,
  challenge: Schema.Struct({ id: Schema.String, name: Schema.String }),
  questions: Schema.Int,
  players: Schema.Int,
  winner: Schema.NullOr(Schema.String),
  records: Schema.Array(CpdRecord),
})
export type CpdSession = typeof CpdSession.Type

/** Read back sessions saved by the web app (offline copy), or null if damaged or outdated. */
export const decodeCpdSessions = (input: unknown): ReadonlyArray<CpdSession> | null => {
  const result = Schema.decodeUnknownOption(Schema.Array(CpdSession))(input)
  return result._tag === "Some" ? result.value : null
}
