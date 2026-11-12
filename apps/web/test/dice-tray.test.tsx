import { DEFAULT_RULES, SOLO_TARGETS, toCardRef, type GameState } from "@vet-rounds/domain"
import { act as engineAct, makeBank, startGame, type Action } from "@vet-rounds/engine"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DiceTray } from "@/game/components/dice-tray"
import { endMs, flatMs, throwOf } from "@/game/throw"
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

  it("TRV-12 throws the dice as cubes of CSS where three.js cannot draw them: the same planned throw, and not dice found already down", () => {
    const start = begin(["Yann", "Camille"])
    const rolled = step(start, { type: "roll" })
    const tray = (state: GameState) => (
      <I18nProvider>
        <DiceTray state={state} act={vi.fn()} />
      </I18nProvider>
    )
    const { container, rerender } = render(tray(start))
    expect(container.querySelector(".die-flown, .dice-flight")).toBeNull()

    rerender(tray(rolled))
    // The flat dice wait for the planned flights, as they do for three.js.
    const plan = throwOf(rolled)
    const flown = [...container.querySelectorAll<HTMLElement>(".die-flown")]
    expect(flown.map((die) => die.style.getPropertyValue("--rest"))).toEqual([`${plan.discipline?.restMs ?? 0}ms`, `${plan.difficulty.restMs}ms`])
    expect(container.querySelector<HTMLElement>(".dice-flight[aria-hidden='true']")?.style.getPropertyValue("--end")).toBe(`${endMs(plan)}ms`)
    // Each die in the air is a cube of its six faces, each on its body, with a shadow of its own.
    const cubes = [...container.querySelectorAll<HTMLElement>(".dice-flight .die3d")]
    expect(cubes).toHaveLength(2)
    for (const cube of cubes) {
      expect(cube.querySelectorAll(".die3d-face")).toHaveLength(6)
      expect(cube.querySelectorAll(".die3d-body > .die3d-bevel")).toHaveLength(6)
      expect(cube.querySelectorAll(".die3d-shadow")).toHaveLength(1)
    }
    expect(screen.getByText("Cardiology")).toBeTruthy()

    // Another action leaves them alone; an Escape then a new throw throws them again.
    const first = flown[0]
    rerender(tray(step(rolled, { type: "draw" })))
    expect(container.querySelector(".die-flown")).toBe(first)
    rerender(tray(step(rolled, { type: "escape" })))
    expect(container.querySelector(".die-flown")).toBeNull()
    rerender(tray(step(step(rolled, { type: "escape" }), { type: "roll" })))
    expect(container.querySelectorAll(".die-flown")).toHaveLength(2)
    expect(container.querySelector(".die-flown")).not.toBe(first)
    cleanup()

    // A reload: the dice are already down.
    const reloaded = render(tray(rolled))
    expect(reloaded.container.querySelector(".die-flown, .dice-flight")).toBeNull()
    expect(screen.getByText("Cardiology")).toBeTruthy()
  })

  it("TRV-12 with reduced motion nothing is thrown: the dice are set down", () => {
    const start = begin(["Yann", "Camille"])
    const tray = (state: GameState) => (
      <I18nProvider>
        <DiceTray state={state} act={vi.fn()} shown="still" />
      </I18nProvider>
    )
    const { container, rerender } = render(tray(start))
    rerender(tray(step(start, { type: "roll" })))
    expect(container.querySelector(".die-flown, .dice-flight")).toBeNull()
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
    expect(container.querySelector(".die3d")).toBeNull()
    const plan = throwOf(rolled)
    const end = `${endMs(plan)}ms`
    // A die is named as it stops, each in its turn; the flat dice are put down when the last one is, and the canvas melts into them.
    const flat = `${flatMs(plan)}ms`
    const flown = [...container.querySelectorAll<HTMLElement>(".die-flown")]
    expect(flown.map((die) => [die.style.getPropertyValue("--rest"), die.style.getPropertyValue("--flat")])).toEqual([
      [`${plan.discipline?.restMs ?? 0}ms`, flat],
      [`${plan.difficulty.restMs}ms`, flat],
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
    expect(container.querySelectorAll(".die-flown")).toHaveLength(1)
    expect(container.querySelectorAll(".dice-flight .die3d")).toHaveLength(1)
  })
})
