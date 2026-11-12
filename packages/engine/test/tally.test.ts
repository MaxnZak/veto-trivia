import type { GameState } from "@vet-rounds/domain"
import { describe, expect, it } from "vitest"
import { tallies, type Action, type TallyTick } from "../src/index.ts"
import { Table } from "./helpers.ts"

/** Apply an action on the table and return what it taught about the cards. */
const step = (t: Table, action: Action): Array<TallyTick> => {
  const before: GameState = t.state
  return tallies(before, t.do(action), action)
}
const fields = (ticks: Array<TallyTick>) => ticks.map((x) => x.field)

describe("ADM-15, ADM-17 what each action counts for a card", () => {
  it("a draw, then an answer on one's own turn: counted for the pass rate", () => {
    const t = new Table()
    t.roll("cardio", "green")
    const drawn = step(t, { type: "draw" })
    const card = t.state.turn.card?.id
    expect(drawn).toEqual([{ cardId: card, field: "draws" }])
    expect(step(t, { type: "judge", correct: true })).toEqual([
      { cardId: card, field: "answers" },
      { cardId: card, field: "correct" },
    ])
  })

  it("an escape after seeing the card", () => {
    const t = new Table()
    t.roll("cardio", "green")
    step(t, { type: "draw" })
    const card = t.state.turn.card?.id
    expect(step(t, { type: "escape" })).toEqual([{ cardId: card, field: "escapes" }])
  })

  it("a miss, then a steal: the holder's miss counts, the steal is apart", () => {
    const t = new Table()
    t.roll("cardio", "green")
    step(t, { type: "draw" })
    const ticks = [...step(t, { type: "judge", correct: false })]
    if (t.state.phase === "stealPick") {
      const stealer = t.state.players.find((p) => p.id !== t.state.turn.holderId)?.id ?? ""
      ticks.push(...step(t, { type: "pickStealer", stealerId: stealer }), ...step(t, { type: "judge", correct: true }))
    }
    expect(fields(ticks)).toEqual(["answers", "steals", "stealsCorrect"])
  })

  it("an answer helped by a Monkey does not count for the pass rate", () => {
    const t = new Table()
    t.roll("cardio", "green")
    step(t, { type: "draw" })
    step(t, { type: "callMonkey" })
    const helper = t.state.players.find((p) => p.id !== t.state.turn.holderId)?.id ?? ""
    step(t, { type: "pickHelper", helperId: helper })
    expect(step(t, { type: "judge", correct: true })).toEqual([])
  })
})
