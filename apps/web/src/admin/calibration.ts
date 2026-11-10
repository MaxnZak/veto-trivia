import type { AdminCard, CardStats } from "@vet-rounds/api"
import { addTally, calibrationOf, DEFAULT_THRESHOLDS, DIFFICULTIES, emptyTally, EXPECTED_PASS_RATE, type CalibrationThresholds, type CardTally, type Difficulty } from "@vet-rounds/domain"
import { useState } from "react"

/*
 * Calibration in the admin space (SPEC ADM-18, ADM-19): each card's totals for
 * its current wording, the thresholds an admin chose, and each colour's real
 * pass rate against the one it was designed around.
 */

/** Each card's totals for its current stats version: earlier wordings do not count. */
export const currentTallies = (cards: ReadonlyArray<AdminCard>, stats: ReadonlyArray<CardStats>): Map<string, CardTally> => {
  const version = new Map(cards.map((c) => [c.card.id, c.statsVersion]))
  const out = new Map<string, CardTally>()
  for (const s of stats) {
    if (version.get(s.cardId) !== s.statsVersion) continue
    out.set(s.cardId, { draws: s.draws, escapes: s.escapes, answers: s.answers, correct: s.correct, steals: s.steals, stealsCorrect: s.stealsCorrect })
  }
  return out
}

export interface ColourRate {
  readonly difficulty: Difficulty
  readonly answers: number
  /** Pooled over the colour's cards; null without answers. */
  readonly rate: number | null
  readonly expected: number
  readonly easier: number
  readonly harder: number
}

/** Published full-bank cards only: the ones games deal. */
export const colourRates = (cards: ReadonlyArray<AdminCard>, tallies: ReadonlyMap<string, CardTally>, t: CalibrationThresholds): Array<ColourRate> =>
  DIFFICULTIES.map((difficulty) => {
    const mine = cards.filter((c) => c.bank === "full" && c.status === "published" && c.card.difficulty === difficulty)
    const sum = mine.reduce((acc, c) => addTally(acc, tallies.get(c.card.id) ?? emptyTally()), emptyTally())
    const verdicts = mine.map((c) => calibrationOf(tallies.get(c.card.id) ?? emptyTally(), difficulty, t).verdict)
    return {
      difficulty,
      answers: sum.answers,
      rate: sum.answers ? sum.correct / sum.answers : null,
      expected: EXPECTED_PASS_RATE[difficulty],
      easier: verdicts.filter((v) => v === "easier").length,
      harder: verdicts.filter((v) => v === "harder").length,
    }
  })

const KEY = "vet-rounds.calibration.v1"

const readThresholds = (): CalibrationThresholds => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<CalibrationThresholds> | null
    const ok = (n: unknown, min: number, max: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= min && n <= max
    return {
      minAnswers: ok(raw?.minAnswers, 1, 1000) ? raw.minAnswers : DEFAULT_THRESHOLDS.minAnswers,
      gapPoints: ok(raw?.gapPoints, 1, 100) ? raw.gapPoints : DEFAULT_THRESHOLDS.gapPoints,
    }
  } catch {
    return DEFAULT_THRESHOLDS
  }
}

/** The thresholds this admin works with, remembered on the device (SPEC ADM-18: "réglables"). */
export function useThresholds(): [CalibrationThresholds, (next: CalibrationThresholds) => void] {
  const [value, setValue] = useState(readThresholds)
  const set = (next: CalibrationThresholds) => {
    setValue(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // not remembered, still applied
    }
  }
  return [value, set]
}
