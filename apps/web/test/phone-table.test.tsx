import { DEFAULT_RULES, toCardRef, type GameState } from "@vet-rounds/domain"
import { act as engineAct, makeBank, startGame, type Action } from "@vet-rounds/engine"
import { act, cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Deck } from "@/components/game/deck"
import { PhoneTable } from "@/game/components/phone-table"
import { BEAT_MS, CLEAR_MS, GAME_CLEAR, readMs, type Clear } from "@/game/phone-sequence"
import { planThrow, ROW, throwOf } from "@/game/throw"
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
  it("TRV-12 TRV-21 are thrown where the card lies, read, then cleared away for the card", () => {
    const start = begin()
    const { container, rerender } = render(table(start))
    const stage = () => container.querySelector("[data-dice]")?.getAttribute("data-dice") ?? "none"
    expect(stage()).toBe("none")
    expect(container.querySelector(".phone-dice")).toBeNull()

    // Thrown: both dice, the same planned throw as anywhere, laid out for a phone, drawn here by the CSS cubes.
    const rolled = step(start, { type: "roll" })
    rerender(table(rolled))
    expect(stage()).toBe("shown")
    expect(container.querySelector("[data-dice]")?.hasAttribute("data-pack")).toBe(true)
    expect([...container.querySelectorAll(".phone-dice .die-flown figcaption")].map((f) => f.textContent)).toEqual(["Cardiology", "Easy"])
    expect(container.querySelectorAll(".phone-dice .dice-flight .die3d")).toHaveLength(2)
    const plan = throwOf(rolled, ROW)
    expect(container.querySelector<HTMLElement>(".phone-dice")?.style.getPropertyValue("--beat")).toBe(`${readMs(plan)}ms`)
    // They lie over the card's place and let every press through: they are told to nobody twice.
    expect(container.querySelector(".phone-dice")?.getAttribute("aria-hidden")).toBe("true")

    // They stay for the beat after the last one has stopped...
    act(() => void vi.advanceTimersByTime(readMs(plan) - 20))
    expect(stage()).toBe("shown")
    expect(readMs(plan)).toBeGreaterThanOrEqual(Math.max(plan.discipline?.restMs ?? 0, plan.difficulty.restMs) + BEAT_MS)
    // ...then leave, the way the game has chosen...
    act(() => void vi.advanceTimersByTime(20))
    expect(stage()).toBe("clearing")
    expect(container.querySelector("[data-dice]")?.getAttribute("data-clear")).toBe(GAME_CLEAR)
    expect(container.querySelectorAll(".phone-dice .die")).toHaveLength(2)
    // ...and the card is there, ready to draw.
    act(() => void vi.advanceTimersByTime(CLEAR_MS[GAME_CLEAR]))
    expect(stage()).toBe("cleared")
    expect(container.querySelector(".phone-dice")).toBeNull()
    expect(container.querySelector(".deck")).toBeTruthy()
  })

  it("TRV-12 shrunk into the corners of the card, the dice stay on it as its indexes until it is drawn", () => {
    const start = begin()
    const { container, rerender } = render(table(start, "corners"))
    const rolled = step(start, { type: "roll" })
    rerender(table(rolled, "corners"))
    act(() => void vi.advanceTimersByTime(readMs(throwOf(rolled, ROW))))
    act(() => void vi.advanceTimersByTime(CLEAR_MS.corners))
    expect(container.querySelector("[data-dice]")?.getAttribute("data-dice")).toBe("cleared")
    expect([...container.querySelectorAll(".phone-dice [data-die]")].map((d) => d.getAttribute("data-die"))).toEqual(["discipline", "difficulty"])
    rerender(table(step(rolled, { type: "draw" }), "corners"))
    expect(container.querySelector(".phone-dice")).toBeNull()
  })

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

describe("a throw planned for a phone", () => {
  it("TRV-12 comes up the screen from where the thumb is, the dice side by side, and never through each other", () => {
    let late = 0
    for (let seed = 1; seed <= 40; seed++) {
      const plan = planThrow(seed * 7919, true, ROW)
      if (!plan.discipline) throw new Error("no discipline die")
      for (const flight of [plan.discipline, plan.difficulty]) {
        // From below (y is up the screen), and it ends in its place.
        expect(flight.frames[1]).toBeLessThan(-1.5)
        expect(Math.abs(flight.frames[0] as number)).toBeLessThan(2.5)
        expect([...flight.frames.slice((flight.count - 1) * 7, (flight.count - 1) * 7 + 3)].map((v) => Math.round(v * 1e4) / 1e4)).toEqual([0, 0, 0.5])
        expect(flight.restMs).toBeLessThanOrEqual(1500)
      }
      if (plan.difficulty.restMs - plan.discipline.restMs < 100) late++
      // The difficulty die rests two dice to the right of the other: they keep clear of each other all the way.
      for (let i = 0; i < Math.max(plan.discipline.count, plan.difficulty.count); i++) {
        const a = Math.min(i, plan.discipline.count - 1) * 7
        const b = Math.min(i, plan.difficulty.count - 1) * 7
        const apart = Math.hypot((plan.discipline.frames[a] as number) - (plan.difficulty.frames[b] as number) - ROW.slot[0], (plan.discipline.frames[a + 1] as number) - (plan.difficulty.frames[b + 1] as number), (plan.discipline.frames[a + 2] as number) - (plan.difficulty.frames[b + 2] as number))
        expect(apart).toBeGreaterThanOrEqual(1.5)
      }
    }
    expect(late).toBeLessThan(6)
  }, 30_000)
})
