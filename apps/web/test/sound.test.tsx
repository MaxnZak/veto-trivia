import { readFileSync } from "node:fs"
import { join } from "node:path"
import { DEFAULT_RULES, toCardRef, type GameState } from "@vet-rounds/domain"
import { act as engineAct, makeBank, startGame, type Action } from "@vet-rounds/engine"
import { act, cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Confetti } from "@/game/components/confetti"
import { SoundToggle } from "@/game/components/sound-toggle"
import { cuesFor, LAND_AT, ROLL_MS } from "@/game/cues"
import type { ThrowStyle } from "@/game/dice-loader"
import { playSound, soundSettings } from "@/game/sound"
import { I18nProvider } from "@/i18n"
import { makeCards } from "./fixtures"

/* Sounds and confetti (SPEC TRV-11, TRV-12). What is heard is not tested, only when and whether. */

const cards = makeCards("open")
const ctx = { bank: makeBank(cards.map(toCardRef)), random: () => 0.01, now: 1_000_000 }
const begin = (): GameState => {
  const started = startGame({ playerNames: ["Yann", "Camille"], rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-short-1" } }, ctx)
  if (!started.ok) throw new Error(started.error._tag)
  return started.state
}
/** Plays the actions in order and returns the cues of the last one. */
const cuesAfter = (actions: Array<Action>, shown: ThrowStyle = "css") => {
  let before = begin()
  let after = before
  for (const action of actions) {
    before = after
    const r = engineAct(before, action, ctx)
    if (!r.ok) throw new Error(r.error.reason)
    after = r.state
  }
  return cuesFor(before, after, actions[actions.length - 1] as Action, shown)
}
const reducedMotion = (reduce: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduce && query.includes("reduce"), media: query }))

beforeEach(() => localStorage.setItem("vet-rounds.locale", "en"))
afterEach(() => {
  cleanup()
  soundSettings.set(true)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("the sound switch", () => {
  it("TRV-11 mutes the game from the table and remembers it on the device", async () => {
    const user = userEvent.setup()
    render(
      <I18nProvider>
        <SoundToggle />
      </I18nProvider>,
    )
    expect(soundSettings.isOn()).toBe(true)
    await user.click(screen.getByRole("button", { name: "Mute the sounds" }))
    expect(soundSettings.isOn()).toBe(false)
    expect(localStorage.getItem("vet-rounds.sound")).toBe("off")

    await user.click(screen.getByRole("button", { name: "Turn the sounds on" }))
    expect(soundSettings.isOn()).toBe(true)
    expect(localStorage.getItem("vet-rounds.sound")).toBeNull()
  })

  it("TRV-11 a device without Web Audio plays nothing and breaks nothing", () => {
    expect(() => playSound("win")).not.toThrow()
  })
})

describe("what an action sounds like", () => {
  const sounds = (actions: Array<Action>, shown: ThrowStyle = "css") => cuesAfter(actions, shown).sounds.map((s) => s.cue)

  it("TRV-11 TRV-12 the dice are thrown, then each is heard when it hits the felt (the CSS die)", () => {
    expect(cuesAfter([{ type: "roll" }]).sounds).toEqual([
      { cue: "throw", delayMs: 0 },
      { cue: "land", delayMs: Math.round(ROLL_MS.discipline * LAND_AT) },
      { cue: "land", delayMs: Math.round(ROLL_MS.difficulty * LAND_AT) },
    ])
    // The picture agrees: every track of the throw has its first impact at that fraction of the roll.
    const css = readFileSync(join(import.meta.dirname, "../src/styles.css"), "utf8")
    for (const track of ["die-fly", "die-spin", "die-tumble-x", "die-tumble-y", "die-height", "die-shadow-height"]) {
      const frames = css.slice(css.indexOf(`@keyframes ${track} {`)).split("@keyframes")[1] ?? ""
      expect(frames, track).toContain(`\n  ${LAND_AT * 100}% {`)
    }
    // Without the tumble there is no throw to hear: the dice are set down.
    expect(sounds([{ type: "roll" }], "still")).toEqual(["land", "land"])
  })

  it("TRV-11 TRV-12 a card drawn snaps, a card won clinks under confetti, a miss thuds", () => {
    const toCard: Array<Action> = [{ type: "roll" }, { type: "draw" }]
    expect(sounds(toCard)).toEqual(["draw"])
    expect(cuesAfter([...toCard, { type: "judge", correct: true }])).toEqual({ sounds: [{ cue: "win", delayMs: 0 }], confetti: "small" })
    expect(cuesAfter([...toCard, { type: "judge", correct: false }])).toEqual({ sounds: [{ cue: "miss", delayMs: 0 }], confetti: null })
  })

  it("TRV-11 TRV-12 a steal sounds like what the stealer did, not like the holder's miss", () => {
    const toSteal: Array<Action> = [{ type: "roll" }, { type: "draw" }, { type: "judge", correct: false }, { type: "pickStealer", stealerId: begin().players[1]?.id ?? "" }]
    expect(cuesAfter([...toSteal, { type: "judge", correct: true }]).confetti).toBe("small")
    expect(sounds([...toSteal, { type: "judge", correct: false }])).toEqual(["miss"])
  })

  it("TRV-11 the Monkey sounds once a helper is named, the Escape when the card goes", () => {
    const toCard: Array<Action> = [{ type: "roll" }, { type: "draw" }]
    expect(sounds([...toCard, { type: "callMonkey" }])).toEqual(["click"])
    expect(sounds([...toCard, { type: "callMonkey" }, { type: "pickHelper", helperId: begin().players[1]?.id ?? "" }])).toEqual(["monkey"])
    expect(sounds([...toCard, { type: "escape" }])).toEqual(["escape"])
  })
})

describe("confetti", () => {
  it("TRV-12 falls where motion is welcome, then clears itself away", () => {
    vi.useFakeTimers()
    reducedMotion(false)
    const { container } = render(<Confetti size="small" />)
    expect(container.querySelectorAll(".confetti > *").length).toBe(28)
    act(() => void vi.advanceTimersByTime(1300))
    expect(container.innerHTML).toBe("")
  })

  it("TRV-12 renders nothing under prefers-reduced-motion", () => {
    reducedMotion(true)
    expect(render(<Confetti size="small" />).container.innerHTML).toBe("")
    expect(render(<Confetti size="big" />).container.innerHTML).toBe("")
  })
})
