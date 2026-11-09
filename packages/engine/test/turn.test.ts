import type { GameState } from "@vet-rounds/domain"
import { describe, expect, it } from "vitest"
import { act } from "../src/index.ts"
import { Table } from "./helpers.ts"

describe("a turn", () => {
  it("§4.2 a choose face opens the pickers, discipline first", () => {
    const t = new Table()
    expect(t.roll("choose", "choose").phase).toBe("chooseDiscipline")
    expect(t.do({ type: "chooseDiscipline", discipline: "neuro" }).phase).toBe("chooseDifficulty")
    expect(t.do({ type: "chooseDifficulty", difficulty: "red" }).phase).toBe("ready")
    expect(t.state.turn).toMatchObject({ discipline: "neuro", difficulty: "red" })
  })

  it("JEU-01 passes the turn in seat order and counts rounds", () => {
    const t = new Table()
    const holders: Array<string> = []
    for (let i = 0; i < 4; i++) {
      holders.push(t.holderName())
      t.dealType("open")
      t.do({ type: "judge", correct: false })
      if (t.state.phase === "stealPick") t.do({ type: "noSteal" })
      t.do({ type: "next" })
    }
    expect(holders).toEqual(["Yann", "Camille", "Inès", "Yann"])
    expect(t.state.round).toBe(2)
  })

  it("JEU-07 the answer is shown to everyone at the end of the turn", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "judge", correct: true })
    expect(t.state.phase).toBe("turnEnd")
    expect(t.state.turn.answerShown).toBe(true)
  })

  it("JEU-03 a card is credited at its colour and wins the game immediately", () => {
    const t = new Table(undefined, ["Yann", "Camille"], { streakLimit: 9 }, { mode: "solo", discipline: "cardio", targetId: "solo-short" })
    let guard = 0
    while (t.state.phase !== "victory" && guard++ < 10) {
      t.dealType("open", "cardio", "red")
      t.do({ type: "judge", correct: true })
      if (t.state.phase === "turnEnd") t.do({ type: "next" })
    }
    expect(t.state.phase).toBe("victory")
    expect(t.state.winnerId).toBe("p1")
    expect(t.player("Yann").cards).toHaveLength(4) // 4 × 4 points = 16
    expect(t.state.session.endedAt).not.toBeNull()
  })

  it("never changes the state it is given", () => {
    const t = new Table()
    const before: GameState = t.state
    const frozen = JSON.stringify(before)
    act(before, { type: "roll" }, t.ctx())
    expect(JSON.stringify(before)).toBe(frozen)
  })

  it("refuses an action outside its phase instead of ignoring it", () => {
    const t = new Table()
    expect(t.refused({ type: "draw" })).toMatch(/ready/)
    expect(t.refused({ type: "judge", correct: true })).toMatch(/question/)
  })

  it("CPD-04 stamps the end of the session once", () => {
    const t = new Table()
    t.do({ type: "endGame" })
    const ended = t.state.session.endedAt
    expect(t.state.phase).toBe("ended")
    expect(t.refused({ type: "endGame" })).toMatch(/over/)
    expect(t.state.session.endedAt).toBe(ended)
  })
})

describe("streak", () => {
  it("JEU-10 a right answer on your own turn plays again, up to the limit", () => {
    const t = new Table(undefined, undefined, { streakLimit: 3 })
    const holders: Array<string> = []
    for (let i = 0; i < 4; i++) {
      holders.push(`${t.holderName()}:${t.state.turn.streak}`)
      t.dealType("open")
      t.do({ type: "judge", correct: true })
      t.do({ type: "next" })
    }
    expect(holders).toEqual(["Yann:1", "Yann:2", "Yann:3", "Camille:1"])
  })

  it("JEU-11 a limit of 1 turns the streak off", () => {
    const t = new Table(undefined, undefined, { streakLimit: 1 })
    t.dealType("open")
    t.do({ type: "judge", correct: true })
    t.do({ type: "next" })
    expect(t.holderName()).toBe("Camille")
  })

  it("JEU-12 a steal never earns another question", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "judge", correct: false })
    t.do({ type: "pickStealer", stealerId: "p3" })
    t.do({ type: "judge", correct: true })
    t.do({ type: "next" })
    expect(t.holderName()).toBe("Camille")
  })
})
