import { describe, expect, it } from "vitest"
import { Table } from "./helpers.ts"

describe("steal on a miss", () => {
  it("JEU-20 a missed open card goes up for grabs", () => {
    const t = new Table()
    t.dealType("open")
    expect(t.do({ type: "judge", correct: false }).phase).toBe("stealPick")
  })

  it("JEU-20 no steal once the answer has been shown (REP-11)", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "showAnswer" })
    expect(t.do({ type: "judge", correct: false }).phase).toBe("turnEnd")
  })

  it("JEU-20 no steal when the rule is off or nobody else is playing", () => {
    const off = new Table(undefined, undefined, { stealOnMiss: false })
    off.dealType("open")
    expect(off.do({ type: "judge", correct: false }).phase).toBe("turnEnd")
    const solo = new Table(undefined, ["Yann"])
    solo.dealType("open")
    expect(solo.do({ type: "judge", correct: false }).phase).toBe("turnEnd")
  })

  it("JEU-22 a right steal takes the card; a wrong one scores nobody", () => {
    const t = new Table()
    t.dealType("open", "cardio", "orange")
    t.do({ type: "judge", correct: false })
    t.do({ type: "pickStealer", stealerId: "p2" })
    t.do({ type: "judge", correct: true })
    expect(t.player("Camille").cards).toEqual([expect.objectContaining({ discipline: "cardio", difficulty: "orange" })])
    expect(t.player("Camille").history.at(-1)?.role).toBe("steal")

    const u = new Table()
    u.dealType("open")
    u.do({ type: "judge", correct: false })
    u.do({ type: "pickStealer", stealerId: "p2" })
    u.do({ type: "judge", correct: false })
    expect(u.state.players.every((p) => p.cards.length === 0)).toBe(true)
  })

  it("JEU-21 the holder cannot steal their own card; nobody going for it ends the turn", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "judge", correct: false })
    expect(t.refused({ type: "pickStealer", stealerId: "p1" })).toMatch(/own card/)
    expect(t.do({ type: "noSteal" }).phase).toBe("turnEnd")
  })

  it("JEU-23 a wrong pick on a true/false is not up for grabs", () => {
    const t = new Table()
    t.dealType("true_false")
    t.do({ type: "recordAttempt", pass: false, choice: 1 })
    expect(t.do({ type: "judge", correct: false }).phase).toBe("turnEnd")
    expect(t.state.log.some((e) => e._tag === "NothingToSteal")).toBe(true)
  })

  it("JEU-23 a true/false nobody attempted is still up for grabs", () => {
    const t = new Table()
    t.dealType("true_false")
    expect(t.do({ type: "judge", correct: false }).phase).toBe("stealPick")
  })

  it("JEU-23 a wrong pick among three options stays up for grabs", () => {
    const t = new Table()
    t.dealType("mcq")
    t.do({ type: "recordAttempt", pass: false, choice: 0 })
    expect(t.do({ type: "judge", correct: false }).phase).toBe("stealPick")
  })

  it("JEU-42 no Monkey or Escape during a steal", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "judge", correct: false })
    t.do({ type: "pickStealer", stealerId: "p2" })
    expect(t.refused({ type: "callMonkey" })).toMatch(/question/)
    expect(t.refused({ type: "escape" })).toMatch(/ready, question/)
  })
})
