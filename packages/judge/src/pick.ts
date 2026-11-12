import type { CardLocale, Locale } from "@vet-rounds/domain"
import { matchChoice } from "./score.ts"
import type { ScoreIndex } from "./terms.ts"
import { matchTrueFalse } from "./verdict.ts"

export interface PickResult {
  /** Index of the option named, or -1 when the answer names none (SPEC REP-25). */
  readonly choice: number
  readonly pass: boolean
}

/**
 * A card answered by picking: one shot, graded on the option named, never on
 * the words of the answer. On a true/false, option 0 is "true" and 1 is "false".
 */
export const judgePick = (spoken: string, card: CardLocale, opts: { index: ScoreIndex; lang: Locale }): PickResult => {
  if (card.type === "open" || card.choices === null || card.correctIndex === null) {
    throw new Error("judgePick is only for cards answered by picking")
  }
  let choice: number
  if (card.type === "true_false") {
    const verdict = matchTrueFalse(spoken, opts.lang)
    choice = verdict == null ? -1 : verdict ? 0 : 1
  } else {
    choice = matchChoice(spoken, card.choices, opts)
  }
  return { choice, pass: choice >= 0 && choice === card.correctIndex }
}

/** A tapped option: the game already knows which one is right. */
export const judgeTap = (choice: number, card: CardLocale): PickResult => ({ choice, pass: choice === card.correctIndex })
