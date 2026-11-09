import { DEFAULT_RULES, DIFFICULTIES, DISCIPLINES, POINTS, toCardRef, type Card, type GameState } from "@vet-rounds/domain"
import { act as engineAct, makeBank, startGame, type Action, type Context } from "@vet-rounds/engine"
import { act, cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Board } from "@/game/components/board"
import { I18nProvider } from "@/i18n"

/*
 * A game played through the real screen and the real engine: the buttons a
 * table presses must drive the engine exactly as the rules say.
 */

const locale = (type: Card["type"], prompt: string, answer: string, choices: Array<string> | null, correctIndex: number | null) => ({
  type,
  prompt,
  sourceText: prompt,
  answer,
  explanation: null,
  accept: null,
  choices,
  correctIndex,
})

const makeCards = (type: "open" | "mcq"): Array<Card> =>
  DISCIPLINES.flatMap((category) =>
    DIFFICULTIES.flatMap((difficulty) =>
      [1, 2].map((i) => ({
        id: `${category}-${difficulty}-${i}`,
        category,
        difficulty,
        points: POINTS[difficulty],
        type,
        image: null,
        locales: {
          en:
            type === "open"
              ? locale("open", `Open question ${category} ${difficulty} ${i}?`, "The answer", null, null)
              : locale("mcq", `Pick one ${category} ${difficulty} ${i}?`, "Right", ["Wrong", "Right", "Also wrong"], 1),
          fr: null,
          es: null,
        },
        translationStatus: { fr: "missing" as const, es: "missing" as const },
        flags: [],
      })),
    ),
  )

let latest: GameState

/** Starts a game in "latest" and returns a screen that plays it through the engine. */
const table = (cards: Array<Card>, names: Array<string>) => {
  const byId = new Map(cards.map((c) => [c.id, c]))
  // 0.01 lands every die on its first face: cardiology, green.
  const ctx: Context = { bank: makeBank(cards.map(toCardRef)), random: () => 0.01, now: 1_000_000 }
  const started = startGame({ playerNames: names, rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-short-1" } }, ctx)
  if (!started.ok) throw new Error(started.error._tag)
  latest = started.state

  function Table() {
    const [state, setState] = useState(latest)
    const dispatch = (action: Action) => {
      const result = engineAct(latest, action, ctx)
      if (!result.ok) throw new Error(`${action.type} refused: ${result.error.reason}`)
      latest = result.state
      setState(result.state)
    }
    return (
      <I18nProvider>
        <Board state={state} byId={byId} act={dispatch} onPlayAgain={() => undefined} onChangeSetup={() => undefined} />
      </I18nProvider>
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
    expect(screen.getByRole("status").textContent).toContain("That's the one.")
    expect(latest.phase).toBe("question")

    await act(() => vi.advanceTimersByTimeAsync(1600))
    expect(latest.players[0]?.correct).toBe(1)
    expect(latest.phase).toBe("turnEnd")
  })
})
