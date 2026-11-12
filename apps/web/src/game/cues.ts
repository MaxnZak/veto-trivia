import type { GameState } from "@vet-rounds/domain"
import type { Action } from "@vet-rounds/engine"
import type { ThrowStyle } from "./dice-loader"
import type { SoundCue } from "./sound-recipes"
import { throwOf, type Lay } from "./throw"

/*
 * What the table hears and sees after an action (SPEC TRV-11, TRV-12), read
 * from the game before and after it. It is derived here, in one place, from
 * what the engine booked: a verdict sounds the same whether it came from a
 * tapped option, the table's buttons, the timer or a spoken answer.
 */

/*
 * A die is heard when it first hits the felt (a knock, then the softer
 * bounce). The throw is planned before it is shown (throw.ts), so the physics
 * says when that is, whatever draws it (dice-loader.ts): three.js or the CSS
 * die. Where nothing is thrown (`still`), the dice are set down, one after
 * the other.
 */

export interface Cues {
  readonly sounds: ReadonlyArray<{ readonly cue: SoundCue; readonly delayMs: number }>
  /** A small burst for a card won, the big one for the game. */
  readonly confetti: "small" | "big" | null
}

const now = (cue: SoundCue): Cues["sounds"] => [{ cue, delayMs: 0 }]

/** `shown`: how the device shows a throw (dice-loader.ts); `lay`: the table it is thrown on (throw.ts), the tray unless said. */
export const cuesFor = (before: GameState, after: GameState, action: Action, shown: ThrowStyle = "css", lay?: Lay): Cues => {
  if (after.phase === "victory" && before.phase !== "victory") return { sounds: now("victory"), confetti: "big" }

  if (action.type === "roll") {
    // One landing per die thrown; a one-discipline game throws only the difficulty die.
    if (shown === "still") return { sounds: [...(after.turn.dice?.discipline != null ? ["land" as const] : []), "land" as const].map((cue, i) => ({ cue, delayMs: i * 140 })), confetti: null }
    const plan = throwOf(after, lay)
    const landings = [...(plan.discipline ? [plan.discipline.landMs] : []), plan.difficulty.landMs]
    return {
      sounds: [{ cue: "throw", delayMs: 0 }, ...landings.map((delayMs) => ({ cue: "land" as const, delayMs: Math.round(delayMs) }))],
      confetti: null,
    }
  }

  if (action.type === "judge") {
    // The verdict just booked: the stealer's when the card was up for grabs, otherwise the holder's.
    const won = (before.phase === "stealAnswer" ? after.turn.steal?.result : after.turn.result) === "correct"
    return won ? { sounds: now("win"), confetti: "small" } : { sounds: now("miss"), confetti: null }
  }

  if (after.turn.escapesUsed > before.turn.escapesUsed) return { sounds: now("escape"), confetti: null }
  // The Monkey sounds when a helper is named and the token is spent, not when the holder is still choosing.
  if (after.turn.monkeyUsed && !before.turn.monkeyUsed) return { sounds: now("monkey"), confetti: null }
  if (after.turn.card && !before.turn.card) return { sounds: now("draw"), confetti: null }
  // Ending the game is not a moment to tick at.
  if (action.type === "endGame") return { sounds: [], confetti: null }
  return { sounds: now("click"), confetti: null }
}
