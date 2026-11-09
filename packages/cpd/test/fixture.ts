import { DEFAULT_RULES, DIFFICULTIES, DISCIPLINES, POINTS, type CardRef, type Difficulty, type Discipline, type GameState, type HistoryEntry, type Role } from "@vet-rounds/domain"
import { makeBank, seeded, startGame } from "@vet-rounds/engine"

/** 19:02 in Paris, 18:02 UTC. */
export const START = Date.UTC(2026, 10, 9, 18, 2)
const MIN = 60_000

const cards: Array<CardRef> = DISCIPLINES.flatMap((discipline) => DIFFICULTIES.map((difficulty) => ({ id: `${discipline}-${difficulty}`, discipline, difficulty, type: "open" as const, optionCount: null })))

export const TEXT: Record<string, { question: string; answer: string }> = {
  "cardio-orange": { question: "What is the name of the gene predisposing Maine Coons to HCM?", answer: "MyBPC3." },
  "nephro-yellow": { question: "Which staging system is used for chronic kidney disease in dogs and cats?", answer: "The IRIS staging system." },
  "neuro-red": { question: "Where does the first-order neuron of the oculosympathetic pathway synapse?", answer: "Between the T1 and T3 spinal cord levels." },
  "emergency-green": { question: "What is the shock index in the dog?", answer: "Heart rate divided by systolic blood pressure." },
}

export interface Play {
  readonly seat: number
  readonly discipline: Discipline
  readonly difficulty: Difficulty
  readonly correct: boolean
  readonly role?: Role
}

/** A finished game with the given cards played, ended after `minutes`. */
export const finishedGame = (names: Array<string>, plays: ReadonlyArray<Play>, minutes = 92): GameState => {
  const started = startGame(
    { playerNames: names, rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-std-2" } },
    { bank: makeBank(cards), random: seeded(3), now: START },
  )
  if (!started.ok) throw new Error(started.error._tag)
  const state = started.state
  const players = state.players.map((p) => {
    const mine = plays.filter((x) => x.seat === p.seat)
    const history: Array<HistoryEntry> = mine.map((x, i) => ({
      cardId: `${x.discipline}-${x.difficulty}`, discipline: x.discipline, difficulty: x.difficulty, points: POINTS[x.difficulty],
      role: x.role ?? "turn", outcome: x.correct ? "correct" : "missed", helped: false, at: START + (i + 1) * MIN,
    }))
    const won = mine.filter((x) => x.correct).map((x) => ({ cardId: `${x.discipline}-${x.difficulty}`, discipline: x.discipline, difficulty: x.difficulty }))
    return { ...p, history, cards: won, answered: history.length, correct: won.length }
  })
  return { ...state, players, phase: "ended", session: { ...state.session, endedAt: START + minutes * MIN } }
}

export const cardText = (id: string) => TEXT[id] ?? { question: `Question about ${id}?`, answer: `Answer about ${id}.` }
