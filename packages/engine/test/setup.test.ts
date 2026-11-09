import { DEFAULT_RULES } from "@vet-rounds/domain"
import { describe, expect, it } from "vitest"
import { makeBank, seeded, startGame, type GameSetup } from "../src/index.ts"
import { testCards } from "./helpers.ts"

const ctx = { bank: makeBank(testCards()), random: seeded(1), now: Date.UTC(2026, 10, 9, 18) }
const setup = (playerNames: Array<string>, extra: Partial<GameSetup> = {}): GameSetup => ({
  playerNames,
  rules: DEFAULT_RULES,
  challenge: { mode: "spread", challengeId: "ch-short-1" },
  ...extra,
})
const errorOf = (s: GameSetup) => {
  const r = startGame(s, ctx)
  return r.ok ? null : r.error._tag
}

describe("setup", () => {
  it("SET-01 accepts 1 to 15 players", () => {
    expect(errorOf(setup([]))).toBe("TooFewPlayers")
    expect(errorOf(setup(["Solo"]))).toBeNull()
    expect(errorOf(setup(Array.from({ length: 15 }, (_, i) => `P${i}`)))).toBeNull()
    expect(errorOf(setup(Array.from({ length: 16 }, (_, i) => `P${i}`)))).toBe("TooManyPlayers")
  })

  it("SET-02 trims names, refuses empty and over-long ones", () => {
    expect(errorOf(setup(["  "]))).toBe("EmptyName")
    expect(errorOf(setup(["x".repeat(19)]))).toBe("NameTooLong")
    const r = startGame(setup(["  Yann  "]), ctx)
    expect(r.ok && r.state.players[0]?.name).toBe("Yann")
  })

  it("SET-03 refuses two players with the same person key", () => {
    expect(errorOf(setup(["Anne-Marie", "anne-marie "]))).toBe("DuplicatePlayer")
    expect(errorOf(setup(["Hélène", "Helene"]))).toBe("DuplicatePlayer")
    expect(errorOf(setup(["A. Patel", "Anita Patel"]))).toBeNull()
  })

  it("rejects an unknown challenge and, in one-discipline mode, an empty discipline", () => {
    expect(errorOf(setup(["Yann"], { challenge: { mode: "spread", challengeId: "ch-one-each" } }))).toBe("UnknownChallenge")
    const noCardio = { ...ctx, bank: makeBank(testCards().filter((c) => c.discipline !== "cardio")) }
    const r = startGame(setup(["Yann"], { challenge: { mode: "solo", discipline: "cardio", targetId: "solo-short" } }), noCardio)
    expect(r.ok ? null : r.error._tag).toBe("EmptyDiscipline")
  })

  it("CPD-20 gives the session a dated, unambiguous id", () => {
    const r = startGame(setup(["Yann"]), ctx)
    expect(r.ok && r.state.session.id).toMatch(/^VT-20261109-[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{6}$/)
  })

  it("SET-04 seats players in order with their starting helps", () => {
    const r = startGame(setup(["Yann", "Camille"]), ctx)
    if (!r.ok) throw new Error()
    expect(r.state.players.map((p) => [p.seat, p.monkeys, p.escapes])).toEqual([
      [0, 2, 3],
      [1, 2, 3],
    ])
    expect(r.state.phase).toBe("turnStart")
  })
})
