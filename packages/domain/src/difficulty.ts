import { Schema } from "effect"

/** The four difficulty colours, easiest first (SPEC §4.1). */
export const DIFFICULTIES = ["green", "yellow", "orange", "red"] as const

export const Difficulty = Schema.Literals(DIFFICULTIES)
export type Difficulty = typeof Difficulty.Type

/** What a card of this colour is worth toward a challenge goal. */
export const POINTS: Readonly<Record<Difficulty, number>> = { green: 1, yellow: 2, orange: 3, red: 4 }

/** Share of the answer a spoken answer must cover to pass (SPEC §5.4, REP-22). */
export const SPOKEN_PASS_BAR: Readonly<Record<Difficulty, number>> = {
  green: 0.9,
  yellow: 0.8,
  orange: 0.7,
  red: 0.6,
}
