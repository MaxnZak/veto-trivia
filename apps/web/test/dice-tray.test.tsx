import { DEFAULT_RULES, SOLO_TARGETS, toCardRef, type GameState } from "@vet-rounds/domain"
import { act as engineAct, makeBank, startGame, type Action } from "@vet-rounds/engine"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DiceTray } from "@/game/components/dice-tray"
import { aboveMs, endMs, throwOf } from "@/game/throw"
import { I18nProvider } from "@/i18n"
import { makeCards } from "./fixtures"

/* The dice tray (Tapis): the dice as they fell, and the help tokens, usable only when the rules allow. */

const cards = makeCards("open")
const ctx = { bank: makeBank(cards.map(toCardRef)), random: () => 0.01, now: 1_000_000 }
const begin = (names: Array<string>): GameState => {
  const started = startGame({ playerNames: names, rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-short-1" } }, ctx)
  if (!started.ok) throw new Error(started.error._tag)
  return started.state
}
const step = (state: GameState, action: Action): GameState => {
  const r = engineAct(state, action, ctx)
  if (!r.ok) throw new Error(r.error.reason)
  return r.state
}
const show = (state: GameState, act = vi.fn()) =>
  render(
    <I18nProvider>
      <DiceTray state={state} act={act} />
    </I18nProvider>,
  )

beforeEach(() => localStorage.setItem("vet-rounds.locale", "en"))
afterEach(cleanup)

describe("the dice tray", () => {
  it("shows the dice at rest before the throw, then the faces they landed on", () => {
    const start = begin(["Yann", "Camille"])
    show(start)
    expect(screen.queryByText("Cardiology")).toBeNull()
    cleanup()
    show(step(start, { type: "roll" }))
    expect(screen.getByText("Cardiology")).toBeTruthy()
    expect(screen.getByText("Easy")).toBeTruthy()
  })

  it("Escape works before the draw and on an untouched card, never once answered", async () => {
    const user = userEvent.setup()
    const act = vi.fn()
    const ready = step(begin(["Yann", "Camille"]), { type: "roll" })
    show(ready, act)
    const escape = screen.getByRole("button", { name: /^Escape \(\d\)$/ })
    expect((escape as HTMLButtonElement).disabled).toBe(false)
    await user.click(escape)
    expect(act).toHaveBeenCalledWith({ type: "escape" })
    cleanup()

    const asked = step(ready, { type: "draw" })
    show(asked)
    expect((screen.getByRole("button", { name: /^Monkey \(\d\)$/ }) as HTMLButtonElement).disabled).toBe(false)
    cleanup()
    show(step(asked, { type: "showAnswer" }))
    expect((screen.getByRole("button", { name: /^Escape \(\d\)$/ }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole("button", { name: /^Monkey \(\d\)$/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("offers no Monkey to a player alone at the table", () => {
    show(step(step(begin(["Yann"]), { type: "roll" }), { type: "draw" }))
    expect((screen.getByRole("button", { name: /^Monkey \(\d\)$/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("rolls the dice thrown in front of the table, the discipline die settling first, and not dice found already down", () => {
    const start = begin(["Yann", "Camille"])
    const rolled = step(start, { type: "roll" })
    const tray = (state: GameState) => (
      <I18nProvider>
        <DiceTray state={state} act={vi.fn()} />
      </I18nProvider>
    )
    const { container, rerender } = render(tray(start))
    expect(container.querySelector(".die-thrown")).toBeNull()

    rerender(tray(rolled))
    const thrown = [...container.querySelectorAll<HTMLElement>(".die-thrown")]
    expect(thrown.map((die) => die.style.getPropertyValue("--roll"))).toEqual(["700ms", "900ms"])
    // Each is a cube: five other faces, hidden from assistive technology, and the one it landed on, named underneath.
    for (const die of thrown) {
      expect(die.querySelectorAll(".die-side[aria-hidden='true']")).toHaveLength(5)
      expect(die.querySelectorAll(".die-top")).toHaveLength(1)
    }
    expect(screen.getByText("Cardiology")).toBeTruthy()

    // Another action leaves them alone; an Escape then a new throw rolls them again.
    const first = thrown[0]
    rerender(tray(step(rolled, { type: "draw" })))
    expect(container.querySelector(".die-thrown")).toBe(first)
    rerender(tray(step(rolled, { type: "escape" })))
    expect(container.querySelector(".die-thrown")).toBeNull()
    rerender(tray(step(step(rolled, { type: "escape" }), { type: "roll" })))
    expect(container.querySelectorAll(".die-thrown")).toHaveLength(2)
    expect(container.querySelector(".die-thrown")).not.toBe(first)
    cleanup()

    // A reload: the dice are already down.
    const reloaded = render(tray(rolled))
    expect(reloaded.container.querySelector(".die-thrown")).toBeNull()
    expect(screen.getByText("Cardiology")).toBeTruthy()
  })

  it("TRV-12 where three.js draws the throw, the flat dice wait for it: out of sight until the last die lies still", () => {
    const start = begin(["Yann", "Camille"])
    const rolled = step(start, { type: "roll" })
    const tray = (state: GameState) => (
      <I18nProvider>
        <DiceTray state={state} act={vi.fn()} shown="three" />
      </I18nProvider>
    )
    const { container, rerender } = render(tray(start))
    rerender(tray(rolled))
    // No CSS cube: the flat dice, timed on the planned flights, and the canvas's place over the table.
    expect(container.querySelector(".die-thrown")).toBeNull()
    const plan = throwOf(rolled)
    const end = `${endMs(plan)}ms`
    // A die is named once it lies still and the eye is nearly above it (200 ms before it is).
    const named = (restMs: number) => Math.max(restMs, aboveMs(plan) - 200)
    const flown = [...container.querySelectorAll<HTMLElement>(".die-flown")]
    expect(flown.map((die) => [die.style.getPropertyValue("--rest"), die.style.getPropertyValue("--end")])).toEqual([
      [`${named(plan.discipline?.restMs ?? 0)}ms`, end],
      [`${named(plan.difficulty.restMs)}ms`, end],
    ])
    expect(container.querySelector<HTMLElement>(".dice-flight[aria-hidden='true']")?.style.getPropertyValue("--end")).toBe(end)
    expect(screen.getByText("Cardiology")).toBeTruthy()

    // Another action leaves them alone; a reload finds them lying there.
    const first = flown[0]
    rerender(tray(step(rolled, { type: "draw" })))
    expect(container.querySelector(".die-flown")).toBe(first)
    cleanup()
    expect(render(tray(rolled)).container.querySelector(".die-flown, .dice-flight")).toBeNull()
  })

  it("throws only the difficulty die in a one-discipline game", () => {
    const started = startGame({ playerNames: ["Yann"], rules: DEFAULT_RULES, challenge: { mode: "solo", discipline: "cardio", targetId: SOLO_TARGETS[0]?.id ?? "" } }, ctx)
    if (!started.ok) throw new Error(started.error._tag)
    const { container, rerender } = show(started.state)
    rerender(
      <I18nProvider>
        <DiceTray state={step(started.state, { type: "roll" })} act={vi.fn()} />
      </I18nProvider>,
    )
    const thrown = [...container.querySelectorAll<HTMLElement>(".die-thrown")]
    expect(thrown.map((die) => die.style.getPropertyValue("--roll"))).toEqual(["900ms"])
  })
})
