import type { GameState, TallyField } from "@vet-rounds/domain"
import type { Action } from "./act.ts"

/** One counter a card gains from an action (SPEC ADM-15). */
export interface TallyTick {
  readonly cardId: string
  readonly field: TallyField
}

/**
 * What an action taught about the cards, read from the state before and
 * after it: a card dealt, a card escaped after being seen, and every answer
 * booked into a player's history. The pass rate only counts answers on the
 * holder's own turn without a Monkey; steals are counted apart (SPEC ADM-17).
 * Bonus questions count as neither.
 */
export const tallies = (before: GameState, after: GameState, action: Action): Array<TallyTick> => {
  const ticks: Array<TallyTick> = []
  if (action.type === "draw" && after.turn.card && !before.turn.card) ticks.push({ cardId: after.turn.card.id, field: "draws" })
  if (action.type === "escape" && before.turn.card) ticks.push({ cardId: before.turn.card.id, field: "escapes" })
  after.players.forEach((p, i) => {
    const known = before.players[i]?.history.length ?? 0
    for (const h of p.history.slice(known)) {
      if (h.role === "turn" && !h.helped) {
        ticks.push({ cardId: h.cardId, field: "answers" })
        if (h.outcome === "correct") ticks.push({ cardId: h.cardId, field: "correct" })
      } else if (h.role === "steal") {
        ticks.push({ cardId: h.cardId, field: "steals" })
        if (h.outcome === "correct") ticks.push({ cardId: h.cardId, field: "stealsCorrect" })
      }
    }
  })
  return ticks
}
