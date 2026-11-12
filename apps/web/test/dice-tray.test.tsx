import { DEFAULT_RULES, toCardRef, type GameState } from "@vet-rounds/domain"
import { act as engineAct, makeBank, startGame, type Action } from "@vet-rounds/engine"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DiceTray } from "@/game/components/dice-tray"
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

})
