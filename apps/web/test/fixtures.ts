import { buildSession } from "@vet-rounds/cpd"
import { DEFAULT_RULES, DIFFICULTIES, DISCIPLINES, POINTS, toCardRef, type Card, type CpdSession, type GameState } from "@vet-rounds/domain"
import { act, makeBank, startGame, type Action } from "@vet-rounds/engine"

/* Shared test data: a small bank with every pile, and games played on it. */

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

export const makeCards = (type: "open" | "mcq"): Array<Card> =>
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

/**
 * A two-player game where Yann misses an open cardiology card, nobody steals,
 * and the table ends the game: the raw material of a CPD session.
 */
export const playedGame = (): { state: GameState; cards: Array<Card> } => {
  const cards = makeCards("open")
  let now = 1_800_000_000_000
  const ctx = () => ({ bank: makeBank(cards.map(toCardRef)), random: () => 0.01, now: (now += 60_000) })
  const started = startGame({ playerNames: ["Yann", "Camille"], rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-short-1" } }, ctx())
  if (!started.ok) throw new Error(started.error._tag)
  let state = started.state
  const run = (action: Action) => {
    const result = act(state, action, ctx())
    if (!result.ok) throw new Error(`${action.type}: ${result.error.reason}`)
    state = result.state
  }
  run({ type: "roll" })
  run({ type: "draw" })
  run({ type: "judge", correct: false })
  if (state.phase === "stealPick") run({ type: "noSteal" })
  now += 40 * 60_000
  run({ type: "endGame" })
  return { state, cards }
}

/** The CPD session of playedGame(), Yann having confirmed his attendance. */
export const playedSession = (): CpdSession => {
  const { state, cards } = playedGame()
  const byId = new Map(cards.map((c) => [c.id, c]))
  const yann = state.players[0]?.id ?? ""
  return buildSession(state, {
    confirmations: { [yann]: (state.session.endedAt ?? 0) + 30_000 },
    lang: "en",
    now: (state.session.endedAt ?? 0) + 60_000,
    cardText: (id) => {
      const card = byId.get(id)
      return card ? { question: card.locales.en.prompt, answer: card.locales.en.answer } : null
    },
  })
}
