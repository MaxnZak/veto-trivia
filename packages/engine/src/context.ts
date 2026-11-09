import type { CardRef, Difficulty, Discipline } from "@vet-rounds/domain"
import type { Random } from "./random.ts"

/** The cards available to deal, indexed once. */
export interface Bank {
  readonly byId: ReadonlyMap<string, CardRef>
  readonly byPile: ReadonlyMap<string, ReadonlyArray<string>>
}

export const pileKey = (discipline: Discipline, difficulty: Difficulty): string => `${discipline}/${difficulty}`

export const makeBank = (cards: ReadonlyArray<CardRef>): Bank => {
  const byId = new Map<string, CardRef>()
  const byPile = new Map<string, Array<string>>()
  for (const card of cards) {
    byId.set(card.id, card)
    const key = pileKey(card.discipline, card.difficulty)
    const pile = byPile.get(key)
    if (pile) pile.push(card.id)
    else byPile.set(key, [card.id])
  }
  return { byId, byPile }
}

/** Everything a transition may read from outside the state. */
export interface Context {
  readonly bank: Bank
  readonly random: Random
  /** Current time, in milliseconds. */
  readonly now: number
}
