import { DEFAULT_RULES, toCardRef, type Card, type GameState } from "@vet-rounds/domain"
import { act as engineAct, makeBank, startGame, type Action, type Context } from "@vet-rounds/engine"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Board } from "@/game/components/board"
import { gameStore } from "@/game/store"
import { I18nProvider } from "@/i18n"
import { makeCards } from "./fixtures"

/*
 * A game played through the real screen and the real engine: the buttons a
 * table presses must drive the engine exactly as the rules say.
 */

let latest: GameState

/** Starts a game in "latest" and returns a screen that plays it through the engine. */
const table = (cards: Array<Card>, names: Array<string>) => {
  const byId = new Map(cards.map((c) => [c.id, c]))
  // 0.01 lands every die on its first face: cardiology, green.
  const ctx: Context = { bank: makeBank(cards.map(toCardRef)), random: () => 0.01, now: 1_000_000 }
  const started = startGame({ playerNames: names, rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-short-1" } }, ctx)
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
  it("turns over the card drawn on this screen, in place, and not a card found face up", async () => {
    const user = userEvent.setup()
    const cards = makeCards("open")
    const { container } = render(table(cards, ["Yann", "Camille"]))
    await user.click(screen.getByRole("button", { name: "Throw the dice" }))
    // Face down and face up, the same strip sits above the card: it does not move.
    expect(container.querySelector(".card-flip")).toBeNull()
    expect(screen.getByText("Yann").tagName).toBe("B")

    await user.click(screen.getByRole("button", { name: "Draw the question" }))
    const card = container.querySelector(".card-flip")
    expect(card?.querySelector(".card-flip-back")).toBeTruthy()
    expect(screen.getByText("Yann").tagName).toBe("B")
    // The question is there and answers at once.
    await user.click(screen.getByRole("button", { name: "Show answer" }))
    expect(latest.turn.answerShown).toBe(true)
    cleanup()

    // A reload on the question: the card is simply face up.
    const byId = new Map(cards.map((c) => [c.id, c]))
    const reloaded = render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider>
          <Board state={latest} byId={byId} act={() => undefined} onPlayAgain={() => undefined} onChangeSetup={() => undefined} />
        </I18nProvider>
      </QueryClientProvider>,
    )
    expect(screen.getByRole("heading", { name: /^Open question cardio green/ })).toBeTruthy()
    expect(reloaded.container.querySelector(".card-flip")).toBeNull()
    expect(reloaded.container.querySelector(".card-flip-back")).toBeNull()
  })

  it("does not turn the card over again when the table comes back from the Monkey", () => {
    const cards = makeCards("open")
    const byId = new Map(cards.map((c) => [c.id, c]))
    const ctx: Context = { bank: makeBank(cards.map(toCardRef)), random: () => 0.01, now: 1_000_000 }
    const started = startGame({ playerNames: ["Yann", "Camille"], rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-short-1" } }, ctx)
    if (!started.ok) throw new Error(started.error._tag)
    let state = started.state
    const board = () => (
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <Board state={state} byId={byId} act={() => undefined} onPlayAgain={() => undefined} onChangeSetup={() => undefined} />
        </I18nProvider>
      </QueryClientProvider>
    )
    const queryClient = new QueryClient()
    const { container, rerender } = render(board())
    const play = (action: Action) => {
      const result = engineAct(state, action, ctx)
      if (!result.ok) throw new Error(result.error.reason)
      state = result.state
      rerender(board())
    }
    play({ type: "roll" })
    play({ type: "draw" })
    expect(container.querySelector(".card-flip")).toBeTruthy()
    play({ type: "callMonkey" })
    play({ type: "cancelMonkey" })
    expect(state.phase).toBe("question")
    expect(container.querySelector(".card-flip")).toBeNull()
  })

  it("sets the deck on the table before the first throw and shuffles it only for a game started here", async () => {
    const user = userEvent.setup()
    const cards = makeCards("open")
    const { container } = render(table(cards, ["Yann", "Camille"]))
    // Found as it is (a reload): the pile is there, squared.
    expect(container.querySelectorAll(".deck > *")).toHaveLength(6)
    expect(container.querySelector(".deck-shuffle")).toBeNull()

    // Started on this screen: it is shuffled, until the first action of the game.
    const setup = { playerNames: ["Yann", "Camille"], rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-short-1" } } as const
    act(() => gameStore.start({ source: "demo", setup, state: latest }))
    expect(container.querySelector(".deck.deck-shuffle")).toBeTruthy()
    act(() => void gameStore.dispatch({ type: "roll" }, makeBank(cards.map(toCardRef))))
    expect(container.querySelector(".deck-shuffle")).toBeNull()
    act(() => gameStore.clear())

    // It never holds the game, and it leaves the table with the first throw.
    await user.click(screen.getByRole("button", { name: "Throw the dice" }))
    expect(latest.phase).toBe("ready")
    expect(container.querySelector(".deck")).toBeNull()
  })
})
