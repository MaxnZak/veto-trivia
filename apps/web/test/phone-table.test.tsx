import { DEFAULT_RULES, toCardRef, type GameState } from "@vet-rounds/domain"
import { act as engineAct, makeBank, startGame, type Action } from "@vet-rounds/engine"
import { act, cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Deck } from "@/components/game/deck"
import { PhoneTable } from "@/game/components/phone-table"
import { CLEAR_MS, GAME_CLEAR, readMs, type Clear } from "@/game/phone-sequence"
import { ROW, throwOf } from "@/game/throw"
import { I18nProvider } from "@/i18n"
import { makeCards } from "./fixtures"

/*
 * The dice on a phone (SPEC TRV-12, TRV-21): thrown where the card lies, read, then cleared away for the card.
 * jsdom has no WebGL and no CSS animations: the throw is the CSS die's, and the sequence keeps time by timers.
 */

const cards = makeCards("open")
/** `faces`: the numbers the engine draws the faces with (the discipline first); 0.01 is a plain face on both dice. */
const ctx = (faces: ReadonlyArray<number> = []) => {
  const queue = [...faces]
  return { bank: makeBank(cards.map(toCardRef)), random: () => queue.shift() ?? 0.01, now: 1_000_000 }
}
const begin = (): GameState => {
  const started = startGame({ playerNames: ["Yann", "Camille"], rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-short-1" } }, ctx())
  if (!started.ok) throw new Error(started.error._tag)
  return started.state
}
const step = (state: GameState, action: Action, faces?: ReadonlyArray<number>): GameState => {
  const r = engineAct(state, action, ctx(faces))
  if (!r.ok) throw new Error(r.error.reason)
  return r.state
}
/** A screen of that kind: a phone is narrower than Tailwind's `lg`. */
const screenIs = (kind: "phone" | "wide", reducedMotion = false) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("min-width") ? kind === "wide" : reducedMotion && query.includes("reduce"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }))

const table = (state: GameState, clear?: Clear) => (
  <I18nProvider>
    <PhoneTable state={state} clear={clear}>
      <Deck />
    </PhoneTable>
  </I18nProvider>
)

beforeEach(() => {
  localStorage.setItem("vet-rounds.locale", "en")
  vi.useFakeTimers()
  screenIs("phone")
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("the dice on a phone", () => {
  it("TRV-21 never holds the game: drawing the card under the dice ends it there and then", () => {
    const start = begin()
    const { container, rerender } = render(table(start))
    const rolled = step(start, { type: "roll" })
    rerender(table(rolled))
    act(() => void vi.advanceTimersByTime(300))
    expect(container.querySelector("[data-dice]")?.getAttribute("data-dice")).toBe("shown")
    rerender(table(step(rolled, { type: "draw" })))
    expect(container.querySelector("[data-dice]")).toBeNull()
    expect(container.querySelector(".phone-dice")).toBeNull()
    // During the clearing too.
    cleanup()
    const again = render(table(start))
    again.rerender(table(rolled))
    act(() => void vi.advanceTimersByTime(readMs(throwOf(rolled, ROW)) + 100))
    expect(again.container.querySelector("[data-dice]")?.getAttribute("data-dice")).toBe("clearing")
    again.rerender(table(step(rolled, { type: "draw" })))
    expect(again.container.querySelector("[data-dice]")).toBeNull()
  })

  it("JEU-04 a \"choose\" face keeps the dice on the table, in a row of their own, until the choice is made", () => {
    const start = begin()
    const { container, rerender } = render(table(start))
    // The discipline die lands on "choose".
    const rolled = step(start, { type: "roll" }, [0.99, 0.01])
    expect(rolled.phase).toBe("chooseDiscipline")
    rerender(table(rolled))
    const dice = container.querySelector(".phone-dice")
    expect(dice?.getAttribute("aria-hidden")).toBe("false")
    expect(dice?.className).not.toContain("absolute")
    act(() => void vi.advanceTimersByTime(readMs(throwOf(rolled, ROW)) + 5000))
    expect(container.querySelector("[data-dice]")?.getAttribute("data-dice")).toBe("shown")

    // Chosen: the turn is ready to draw, the same dice (now over the card's place) are cleared at once.
    const ready = step(rolled, { type: "chooseDiscipline", discipline: "neuro" })
    expect(ready.phase).toBe("ready")
    rerender(table(ready))
    expect(container.querySelector(".phone-dice")).toBe(dice)
    expect(dice?.className).toContain("absolute")
    expect(container.querySelector("[data-dice]")?.getAttribute("data-dice")).toBe("clearing")
    expect(container.querySelector(".phone-dice figcaption")?.textContent).toBe("Your choice · Neurology")
    act(() => void vi.advanceTimersByTime(CLEAR_MS[GAME_CLEAR]))
    expect(container.querySelector("[data-dice]")?.getAttribute("data-dice")).toBe("cleared")
  })

  it("TRV-12 shows no dice where nothing is thrown: reduced motion, dice found already down, a wide screen", () => {
    const start = begin()
    const rolled = step(start, { type: "roll" })
    // Found as they are (a reload).
    expect(render(table(rolled)).container.querySelector("[data-dice]")).toBeNull()
    cleanup()
    for (const screen of [() => screenIs("phone", true), () => screenIs("wide")]) {
      screen()
      const { container, rerender } = render(table(start))
      rerender(table(rolled))
      expect(container.querySelector("[data-dice]")).toBeNull()
      expect(container.querySelector(".phone-dice")).toBeNull()
      expect(container.querySelector(".deck")).toBeTruthy()
      cleanup()
    }
  })
})

