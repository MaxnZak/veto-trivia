import { DEFAULT_RULES, DIFFICULTIES, DISCIPLINES, POINTS, toCardRef, type Card, type CardLocale, type DifficultyFace, type DisciplineFace, type GameState } from "@vet-rounds/domain"
import { act, DIFFICULTY_DIE, DISCIPLINE_DIE, makeBank, startGame, type Action } from "@vet-rounds/engine"

/*
 * The table of the animation lab (SPEC TRV-12): a real game of the engine on
 * a bank of sample cards, so the lab shows the very states the game shows.
 * The lab chooses a face the only way the engine allows: through the random
 * numbers it is given. Nothing here is saved or sent anywhere.
 */

const sample = (prompt: string, choices: Array<string>): CardLocale => ({ type: "mcq", prompt, sourceText: prompt, answer: choices[1] ?? "", explanation: null, accept: null, choices, correctIndex: 1 })

const CARDS: ReadonlyArray<Card> = DISCIPLINES.flatMap((category) =>
  DIFFICULTIES.map((difficulty) => ({
    id: `lab-${category}-${difficulty}`,
    category,
    difficulty,
    points: POINTS[difficulty],
    type: "mcq" as const,
    image: null,
    locales: {
      en: sample("Sample card. What is the normal resting heart rate of an adult cat?", ["60 to 100 bpm", "140 to 220 bpm", "250 to 300 bpm", "40 to 60 bpm"]),
      fr: sample("Carte d'essai. Quelle est la fréquence cardiaque normale d'un chat adulte au repos ?", ["60 à 100 bpm", "140 à 220 bpm", "250 à 300 bpm", "40 à 60 bpm"]),
      es: null,
    },
    translationStatus: { fr: "reviewed" as const, es: "missing" as const },
    flags: [],
  })),
)

export const LAB_CARDS: ReadonlyMap<string, Card> = new Map(CARDS.map((c) => [c.id, c]))
const bank = makeBank(CARDS.map(toCardRef))

/** Random numbers that start with the given ones: the engine draws the discipline face first, then the difficulty face. */
const loaded = (first: ReadonlyArray<number>) => {
  const queue = [...first]
  return () => queue.shift() ?? Math.random()
}
const step = (state: GameState, action: Action, numbers: ReadonlyArray<number> = []): GameState => {
  const result = act(state, action, { bank, random: loaded(numbers), now: 0 })
  if (!result.ok) throw new Error(`lab: ${action.type} refused: ${result.error.reason}`)
  return result.state
}
/** The number that makes the engine pick this face of the die. */
const numberFor = <F,>(die: ReadonlyArray<F>, face: F | "random"): number => (face === "random" ? Math.random() : (die.indexOf(face) + 0.5) / die.length)

/** A game about to throw: both dice, or the difficulty die alone in a one-discipline game. */
export const labTable = (dice: "both" | "one"): GameState => {
  const started = startGame(
    { playerNames: ["Yann", "Camille"], rules: { ...DEFAULT_RULES, timerSeconds: 0 }, challenge: dice === "one" ? { mode: "solo", discipline: "cardio", targetId: "solo-short" } : { mode: "spread", challengeId: "ch-short-1" } },
    { bank, random: Math.random, now: 0 },
  )
  if (!started.ok) throw new Error(`lab: ${started.error._tag}`)
  return started.state
}

export interface Wanted {
  readonly discipline: DisciplineFace | "random"
  readonly difficulty: DifficultyFace | "random"
}

/** The table after a throw that lands on the wanted faces. */
export const thrown = (table: GameState, want: Wanted): GameState =>
  step(table, { type: "roll" }, [...(table.soloDiscipline ? [] : [numberFor(DISCIPLINE_DIE, want.discipline)]), numberFor(DIFFICULTY_DIE, want.difficulty)])

/** The same table once every "choose" face has had its choice, as a player would make it: the turn is ready to draw. */
export const chosen = (table: GameState): GameState => {
  const picked = table.phase === "chooseDiscipline" ? step(table, { type: "chooseDiscipline", discipline: "cardio" }) : table
  return picked.phase === "chooseDifficulty" ? step(picked, { type: "chooseDifficulty", difficulty: "yellow" }) : picked
}

/** A card just drawn, for the flip. */
export const drawn = (): GameState => step(thrown(labTable("both"), { discipline: "cardio", difficulty: "yellow" }), { type: "draw" })
