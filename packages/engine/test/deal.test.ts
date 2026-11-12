import { describe, expect, it } from "vitest"
import { Table, testCards } from "./helpers.ts"

describe("dealing", () => {
  it("JEU-70/71 no repeats until a pile runs out, then it reshuffles", () => {
    const t = new Table(testCards(2), ["Yann"], { streakLimit: 1 }) // 4 cards per pile
    const seen: Array<string> = []
    for (let i = 0; i < 6; i++) {
      t.roll("cardio", "green")
      t.do({ type: "draw" })
      seen.push(t.state.turn.card?.id ?? "")
      t.do({ type: "judge", correct: false })
      t.do({ type: "next" })
    }
    expect(new Set(seen.slice(0, 4)).size).toBe(4)
    expect(seen.slice(4).every((id) => seen.slice(0, 4).includes(id))).toBe(true)
  })

  it("JEU-72 an empty pile deals the nearest difficulty and says so", () => {
    const cards = testCards().filter((c) => !(c.discipline === "cardio" && c.difficulty === "red"))
    const t = new Table(cards)
    t.roll("cardio", "red")
    t.do({ type: "draw" })
    expect(t.state.turn).toMatchObject({ difficulty: "orange", substitutedFrom: "red" })
    expect(t.state.log[0]).toMatchObject({ _tag: "DifficultySubstituted", requested: "red", dealt: "orange" })
  })

  it("JEU-72 a discipline with no cards at all goes back to the choice", () => {
    const t = new Table(testCards().filter((c) => c.discipline !== "nephro"))
    t.roll("nephro", "green")
    t.do({ type: "draw" })
    expect(t.state.phase).toBe("chooseDiscipline")
    expect(t.state.log[0]).toMatchObject({ _tag: "DisciplineEmpty", discipline: "nephro" })
  })
})

describe("one discipline", () => {
  const solo = () => new Table(undefined, ["Yann", "Camille"], {}, { mode: "solo", discipline: "nephro", targetId: "solo-short" })

  it("JEU-60 only the difficulty die is thrown", () => {
    const t = solo()
    t.roll(null, "orange")
    expect(t.state.turn.dice).toEqual({ discipline: null, difficulty: "orange" })
    expect(t.state.turn.discipline).toBe("nephro")
    expect(t.state.phase).toBe("ready")
  })

  it("JEU-61 a choose face and a bonus question only ask for the difficulty", () => {
    const t = solo()
    expect(t.roll(null, "choose").phase).toBe("chooseDifficulty")
  })

  it("JEU-62 points still follow the colour, all owed to the one discipline", () => {
    const t = solo()
    expect(t.state.challenge.goals).toEqual([{ discipline: "nephro", points: 16 }])
  })
})

describe("answering for oneself", () => {
  it("REP-22 an open card gets two tries", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "recordAttempt", pass: false, choice: null })
    t.do({ type: "recordAttempt", pass: false, choice: null })
    expect(t.refused({ type: "recordAttempt", pass: true, choice: null })).toMatch(/no tries/)
  })

  it("REP-25 a card answered by picking gets one", () => {
    const t = new Table()
    t.dealType("mcq")
    t.do({ type: "recordAttempt", pass: false, choice: 2 })
    expect(t.refused({ type: "recordAttempt", pass: true, choice: 0 })).toMatch(/no tries/)
  })

  it("REP-24 the stealer gets their own tries", () => {
    const t = new Table()
    t.dealType("open")
    t.do({ type: "recordAttempt", pass: false, choice: null })
    t.do({ type: "recordAttempt", pass: false, choice: null })
    t.do({ type: "judge", correct: false })
    t.do({ type: "pickStealer", stealerId: "p2" })
    t.do({ type: "recordAttempt", pass: true, choice: null })
    expect(t.state.turn.steal?.attempts).toEqual([{ pass: true, choice: null }])
  })
})

describe("CPD history", () => {
  it("CPD-03 records every card actually played, with its role", () => {
    const t = new Table()
    t.dealType("open", "emergency", "yellow")
    t.do({ type: "judge", correct: false })
    t.do({ type: "pickStealer", stealerId: "p2" })
    t.do({ type: "judge", correct: true })
    expect(t.player("Yann").history).toEqual([expect.objectContaining({ role: "turn", outcome: "missed", discipline: "emergency", points: 2 })])
    expect(t.player("Camille").history).toEqual([expect.objectContaining({ role: "steal", outcome: "correct" })])
    expect(t.player("Inès").history).toEqual([])
  })
})
