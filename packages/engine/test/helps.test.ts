import { describe, expect, it } from "vitest"
import { Table } from "./helpers.ts"

describe("Monkey", () => {
  it("JEU-31 is only spent once a helper is chosen; cancelling is free", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "callMonkey" })
    t.do({ type: "cancelMonkey" })
    expect(t.player("Yann").monkeys).toBe(2)
    t.do({ type: "callMonkey" })
    expect(t.refused({ type: "pickHelper", helperId: "p1" })).toMatch(/themselves/)
    t.do({ type: "pickHelper", helperId: "p2" })
    expect(t.player("Yann").monkeys).toBe(1)
    expect(t.refused({ type: "callMonkey" })).toMatch(/one Monkey/)
  })

  it("JEU-30 is refused after the answer is shown or an answer is given", () => {
    const shown = new Table()
    shown.dealType("open")
    shown.do({ type: "showAnswer" })
    expect(shown.refused({ type: "callMonkey" })).toMatch(/shown/)
    const tapped = new Table()
    tapped.dealType("mcq")
    tapped.do({ type: "recordAttempt", pass: false, choice: 0 })
    expect(tapped.refused({ type: "callMonkey" })).toMatch(/already been given/)
  })

  it("JEU-30 needs another player", () => {
    const t = new Table(undefined, ["Yann"])
    t.dealType("open")
    expect(t.refused({ type: "callMonkey" })).toMatch(/another player/)
  })

  it("JEU-32/33/35 a hint that helped earns the helper a free question, before the holder's streak", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "callMonkey" })
    t.do({ type: "pickHelper", helperId: "p3" })
    expect(t.do({ type: "judge", correct: true }).phase).toBe("monkeyJudge")
    t.do({ type: "judgeHelper", helped: true })
    t.do({ type: "next" })
    expect([t.holderName(), t.state.turn.isBonus]).toEqual(["Inès", true])
    expect(t.refused({ type: "roll" })).toMatch(/bonus/)
    t.do({ type: "beginBonusChoice" })
    expect(t.state.phase).toBe("chooseDiscipline")
    t.do({ type: "chooseDiscipline", discipline: "endo" })
    t.do({ type: "chooseDifficulty", difficulty: "red" })
    t.do({ type: "draw" })
    t.do({ type: "judge", correct: true })
    expect(t.player("Inès").history.at(-1)?.role).toBe("bonus")
    t.do({ type: "next" })
    expect([t.holderName(), t.state.turn.streak]).toEqual(["Yann", 2])
  })

  it("JEU-34 a Monkey on a bonus question earns no further reward", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "callMonkey" })
    t.do({ type: "pickHelper", helperId: "p2" })
    t.do({ type: "judge", correct: true })
    t.do({ type: "judgeHelper", helped: true })
    t.do({ type: "next" })
    t.do({ type: "beginBonusChoice" })
    t.do({ type: "chooseDiscipline", discipline: "cardio" })
    t.do({ type: "chooseDifficulty", difficulty: "green" })
    t.do({ type: "draw" })
    t.do({ type: "callMonkey" })
    t.do({ type: "pickHelper", helperId: "p1" })
    expect(t.do({ type: "judge", correct: true }).phase).toBe("turnEnd")
  })

  it("JEU-36 a miss with a Monkey spends it without reward", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "callMonkey" })
    t.do({ type: "pickHelper", helperId: "p2" })
    expect(t.do({ type: "judge", correct: false }).phase).toBe("stealPick")
    expect(t.state.pendingBonusId).toBeNull()
  })
})

describe("Escape", () => {
  it("JEU-41 rerolls, burns the card, keeps the streak and records nothing", () => {
    const t = new Table(undefined, undefined, { streakLimit: 3 })
    t.dealType("open")
    t.do({ type: "judge", correct: true })
    t.do({ type: "next" })
    t.dealType("open", "neuro", "red")
    const burned = t.state.turn.card?.id
    t.do({ type: "escape" })
    expect(t.state.phase).toBe("turnStart")
    expect(t.state.turn).toMatchObject({ streak: 2, card: null, escapesUsed: 1 })
    expect(t.player("Yann").escapes).toBe(2)
    expect(t.player("Yann").history).toHaveLength(1)
    expect(Object.values(t.state.deck).flat()).not.toContain(burned)
  })

  it("JEU-40 is usable before drawing, refused after the answer is shown or given", () => {
    const t = new Table()
    t.roll("cardio", "green")
    expect(t.do({ type: "escape" }).phase).toBe("turnStart")
    t.dealType("open")
    t.do({ type: "showAnswer" })
    expect(t.refused({ type: "escape" })).toMatch(/shown/)
  })

  it("JEU-40 stops when none are left", () => {
    const t = new Table(undefined, undefined, { escapes: 0 })
    t.roll("cardio", "green")
    expect(t.refused({ type: "escape" })).toMatch(/no escapes/)
  })
})
