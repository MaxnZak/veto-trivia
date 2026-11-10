import { Schema } from "effect"
import type { Difficulty } from "./difficulty.ts"

/*
 * Card calibration (SPEC ADM-15..19): do real games agree with the colour a
 * card was given? Only per-card totals exist, with no person, practice or
 * session attached (ADM-16).
 */

/** The pass rate each colour was designed around (SPEC §4.1). */
export const EXPECTED_PASS_RATE: Readonly<Record<Difficulty, number>> = { green: 0.85, yellow: 0.65, orange: 0.45, red: 0.3 }

/** What one card went through, summed over games. */
export const CardTally = Schema.Struct({
  /** Times it was dealt. */
  draws: Schema.Int,
  /** Times the holder saw it and escaped. */
  escapes: Schema.Int,
  /** Answers on the holder's own turn without a Monkey: the ones the pass rate is read from (ADM-17). */
  answers: Schema.Int,
  correct: Schema.Int,
  /** Steals are apart: the stealer already saw an attempt fail. */
  steals: Schema.Int,
  stealsCorrect: Schema.Int,
})
export type CardTally = typeof CardTally.Type
export type TallyField = keyof CardTally

export const TALLY_FIELDS: ReadonlyArray<TallyField> = ["draws", "escapes", "answers", "correct", "steals", "stealsCorrect"]
export const emptyTally = (): CardTally => ({ draws: 0, escapes: 0, answers: 0, correct: 0, steals: 0, stealsCorrect: 0 })

export const addTally = (a: CardTally, b: CardTally): CardTally => ({
  draws: a.draws + b.draws,
  escapes: a.escapes + b.escapes,
  answers: a.answers + b.answers,
  correct: a.correct + b.correct,
  steals: a.steals + b.steals,
  stealsCorrect: a.stealsCorrect + b.stealsCorrect,
})

/** When a card is marked as off its colour. Both can be changed in the admin space (ADM-18). */
export interface CalibrationThresholds {
  /** Answers needed before judging a card. */
  readonly minAnswers: number
  /** Gap, in percentage points, between the real and the expected rate. */
  readonly gapPoints: number
}
export const DEFAULT_THRESHOLDS: CalibrationThresholds = { minAnswers: 20, gapPoints: 20 }

export interface Calibration {
  /** Real pass rate, 0..1; null without answers. */
  readonly rate: number | null
  readonly expected: number
  /** Real minus expected, in percentage points; null without answers. */
  readonly gap: number | null
  /** "tooFew" until there are enough answers to judge. */
  readonly verdict: "easier" | "harder" | "asExpected" | "tooFew"
}

export const calibrationOf = (tally: CardTally, difficulty: Difficulty, t: CalibrationThresholds = DEFAULT_THRESHOLDS): Calibration => {
  const expected = EXPECTED_PASS_RATE[difficulty]
  const rate = tally.answers ? tally.correct / tally.answers : null
  const gap = rate === null ? null : Math.round((rate - expected) * 1000) / 10
  const verdict = gap === null || tally.answers < t.minAnswers ? "tooFew" : gap > t.gapPoints ? "easier" : gap < -t.gapPoints ? "harder" : "asExpected"
  return { rate, expected, gap, verdict }
}
