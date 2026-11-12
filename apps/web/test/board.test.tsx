import { DEFAULT_RULES, toCardRef, type Card, type GameState } from "@vet-rounds/domain"
import { act as engineAct, makeBank, startGame, type Action, type Context } from "@vet-rounds/engine"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Board } from "@/game/components/board"
import { I18nProvider } from "@/i18n"
import { makeCards } from "./fixtures"

/*
 * A game played through the real screen and the real engine: the buttons a
 * table presses must drive the engine exactly as the rules say.
 */

let latest: GameState

/** Starts a game in "latest" and returns a screen that plays it through the engine. */
const table = (cards: Array<Card>, names: Array<string>, rules = DEFAULT_RULES) => {
  const byId = new Map(cards.map((c) => [c.id, c]))
  // 0.01 lands every die on its first face: cardiology, green.
  const ctx: Context = { bank: makeBank(cards.map(toCardRef)), random: () => 0.01, now: 1_000_000 }
  const started = startGame({ playerNames: names, rules, challenge: { mode: "spread", challengeId: "ch-short-1" } }, ctx)
  if (!started.ok) throw new Error(started.error._tag)
  latest = started.state
  const queryClient = new QueryClient()

  function Table() {
    const [state, setState] = useState(latest)
    const dispatch = (action: Action) => {
      const result = engineAct(latest, action, ctx)
      if (!result.ok) throw new Error(`${action.type} refused: ${result.error.reason}`)
      latest = result.state
      setState(result.state)
    }
    return (
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <Board state={state} byId={byId} act={dispatch} onPlayAgain={() => undefined} onChangeSetup={() => undefined} />
        </I18nProvider>
      </QueryClientProvider>
    )
  }
  return <Table />
}

beforeEach(() => localStorage.setItem("vet-rounds.locale", "en"))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("a turn on the shared screen", () => {
  it("throws the dice, draws an open card and books the table's verdict", async () => {
    const user = userEvent.setup()
    render(table(makeCards("open"), ["Yann", "Camille"]))

    expect(screen.getByRole("heading", { name: "Yann" })).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Throw the dice" }))
    expect(latest.phase).toBe("ready")
    expect(latest.turn.discipline).toBe("cardio")
    expect(latest.turn.difficulty).toBe("green")

    await user.click(screen.getByRole("button", { name: "Draw the question" }))
    expect(latest.phase).toBe("question")
    expect(screen.getByRole("heading", { name: /^Open question cardio green/ })).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Got it" }))
    const yann = latest.players.find((p) => p.name === "Yann")
    expect(yann?.cards).toHaveLength(1)
    expect(yann?.correct).toBe(1)
    expect(latest.phase).toBe("turnEnd")
    expect(screen.getByRole("region", { name: "Answer" }).textContent).toContain("The answer")
  })

  it("offers a missed card up for grabs and lets a stealer win it", async () => {
    const user = userEvent.setup()
    render(table(makeCards("open"), ["Yann", "Camille"]))

    await user.click(screen.getByRole("button", { name: "Throw the dice" }))
    await user.click(screen.getByRole("button", { name: "Draw the question" }))
    await user.click(screen.getByRole("button", { name: "I don't know" }))
    expect(latest.phase).toBe("stealPick")

    await user.click(screen.getByRole("button", { name: /^Camille/ }))
    expect(latest.phase).toBe("stealAnswer")
    await user.click(screen.getByRole("button", { name: "Got it" }))

    const camille = latest.players.find((p) => p.name === "Camille")
    expect(camille?.cards).toHaveLength(1)
    expect(latest.players.find((p) => p.name === "Yann")?.cards).toHaveLength(0)
  })

  it("judges a tapped option by itself after a pause", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) })
    render(table(makeCards("mcq"), ["Yann"]))

    await user.click(screen.getByRole("button", { name: "Throw the dice" }))
    await user.click(screen.getByRole("button", { name: "Draw the question" }))
    await user.click(screen.getByRole("button", { name: /Right$/ }))
    expect(screen.getByRole("status").textContent).toContain("That's the one")
    expect(latest.phase).toBe("question")

    await act(() => vi.advanceTimersByTimeAsync(1600))
    expect(latest.players[0]?.correct).toBe(1)
    expect(latest.phase).toBe("turnEnd")
  })
})

describe("the motion of the table", () => {
  it("scores a typed answer under the say-it-out-loud rule: two tries on an open card, then the steal", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(table(makeCards("open"), ["Yann", "Camille"], { ...DEFAULT_RULES, voiceAnswers: true }))
    await user.click(screen.getByRole("button", { name: "Throw the dice" }))
    await user.click(screen.getByRole("button", { name: "Draw the question" }))

    const field = () => screen.getByRole("textbox", { name: "Or type the answer" })
    expect(screen.getByText(/Try 1 of 2/)).toBeTruthy()
    await user.type(field(), "banana")
    await user.click(screen.getByRole("button", { name: "Score it" }))
    expect(latest.turn.attempts).toEqual([expect.objectContaining({ pass: false, heard: "banana" })])
    expect(screen.getByText("One more try")).toBeTruthy()
    // A first miss is not booked: the second try waits as long as it takes.
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(latest.phase).toBe("question")

    expect(screen.getByText(/Try 2 of 2/)).toBeTruthy()
    await user.type(field(), "banana again")
    await user.click(screen.getByRole("button", { name: "Score it" }))
    await act(() => vi.advanceTimersByTimeAsync(3000))
    expect(latest.phase).toBe("stealPick")
  })

  it("books a typed answer that matches and recaps it at the end of the turn", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const cards = makeCards("open").map((c) => ({ ...c, locales: { ...c.locales, en: { ...c.locales.en, answer: "Pimobendan, a calcium sensitiser." } } }))
    render(table(cards, ["Yann", "Camille"], { ...DEFAULT_RULES, voiceAnswers: true }))
    await user.click(screen.getByRole("button", { name: "Throw the dice" }))
    await user.click(screen.getByRole("button", { name: "Draw the question" }))
    await user.type(screen.getByRole("textbox", { name: "Or type the answer" }), "pimobendan calcium sensitiser")
    await user.click(screen.getByRole("button", { name: "Score it" }))
    expect(latest.turn.attempts.at(-1)?.pass).toBe(true)
    expect(screen.queryByRole("textbox", { name: "Or type the answer" })).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(latest.phase).toBe("turnEnd")
    expect(screen.getByRole("region", { name: "What was said" }).textContent).toContain("pimobendan calcium sensitiser")
  })
})
