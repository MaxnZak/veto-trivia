import { DEFAULT_RULES, toCardRef } from "@vet-rounds/domain"
import { makeBank, startGame, type GameSetup } from "@vet-rounds/engine"
import { afterEach, describe, expect, it, vi } from "vitest"
import { flushWrites } from "@/lib/persist"
import { makeCards } from "./fixtures"

/* The game in progress and the counters are saved off the tap path, and never lost on a close (SPEC JEU-94, ADM-15). */

vi.mock("@/lib/supabase", () => ({ accessToken: () => Promise.resolve("t") }))
const { gameStore } = await import("@/game/store")

const GAME = "vet-rounds.game.v1"
const cards = makeCards("open")
const bank = makeBank(cards.map(toCardRef))
const setup: GameSetup = { playerNames: ["Yann", "Camille"], rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-short-1" } }

const begin = () => {
  const started = startGame(setup, { bank, random: () => 0.01, now: 1_000_000 })
  if (!started.ok) throw new Error(started.error._tag)
  gameStore.start({ source: "demo", setup, state: started.state })
  flushWrites()
}

afterEach(() => {
  gameStore.clear()
  localStorage.clear()
})

describe("saving the game", () => {
  it("JEU-94 the screen is told at once; the save follows and survives a closed page", () => {
    begin()
    const seen = vi.fn()
    const off = gameStore.subscribe(seen)
    const savedBefore = localStorage.getItem(GAME)
    expect(gameStore.dispatch({ type: "roll" }, bank)).toBeNull()
    expect(seen).toHaveBeenCalledTimes(1)
    // Not written on the tap itself…
    expect(localStorage.getItem(GAME)).toBe(savedBefore)
    // …but before the page goes away.
    window.dispatchEvent(new Event("pagehide"))
    expect(JSON.parse(localStorage.getItem(GAME) ?? "null")).toEqual(JSON.parse(JSON.stringify(gameStore.get())))
    off()
  })

  it("JEU-94 a cleared game leaves the device at once (sign-out)", () => {
    begin()
    expect(localStorage.getItem(GAME)).not.toBeNull()
    gameStore.clear()
    expect(localStorage.getItem(GAME)).toBeNull()
  })
})
