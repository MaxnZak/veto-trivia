import { DEFAULT_RULES, DIFFICULTIES, DISCIPLINES, type CardRef, type DifficultyFace, type DisciplineFace, type GameState, type HouseRules } from "@vet-rounds/domain"
import { act, DIFFICULTY_DIE, DISCIPLINE_DIE, makeBank, seeded, startGame, type Action, type ChallengeChoice, type Context, type Random } from "../src/index.ts"

/** `open` open cards, one true/false and one 3-option card in every pile. */
export const testCards = (open = 8): Array<CardRef> => {
  const cards: Array<CardRef> = []
  for (const discipline of DISCIPLINES) {
    for (const difficulty of DIFFICULTIES) {
      const base = `${discipline}-${difficulty}`
      for (let i = 1; i <= open; i++) cards.push({ id: `${base}-open${i}`, discipline, difficulty, type: "open", optionCount: null })
      cards.push({ id: `${base}-tf`, discipline, difficulty, type: "true_false", optionCount: 2 })
      cards.push({ id: `${base}-mcq3`, discipline, difficulty, type: "mcq", optionCount: 3 })
    }
  }
  return cards
}

/** Random values that make the next pick land on these die faces. */
const facesTo = (discipline: DisciplineFace | null, difficulty: DifficultyFace): Array<number> => {
  const at = (faces: ReadonlyArray<string>, face: string) => (faces.indexOf(face) + 0.5) / faces.length
  return [...(discipline ? [at(DISCIPLINE_DIE, discipline)] : []), at(DIFFICULTY_DIE, difficulty)]
}

export class Table {
  state: GameState
  private readonly queue: Array<number> = []
  private readonly fallback: Random = seeded(7)
  now = 1_000_000

  readonly cards: Array<CardRef>

  constructor(
    cards: Array<CardRef> = testCards(),
    names: Array<string> = ["Yann", "Camille", "Inès"],
    rules: Partial<HouseRules> = {},
    challenge: ChallengeChoice = { mode: "spread", challengeId: "ch-short-1" },
  ) {
    this.cards = cards
    const started = startGame({ playerNames: names, rules: { ...DEFAULT_RULES, ...rules }, challenge }, this.ctx())
    if (!started.ok) throw new Error(started.error._tag)
    this.state = started.state
  }

  ctx(): Context {
    return { bank: makeBank(this.cards), random: () => this.queue.shift() ?? this.fallback(), now: this.now }
  }

  /** Apply an action that must be legal. */
  do(action: Action): GameState {
    this.now += 1000
    const result = act(this.state, action, this.ctx())
    if (!result.ok) throw new Error(`${action.type} refused in ${result.error.phase}: ${result.error.reason}`)
    this.state = result.state
    return this.state
  }

  /** Apply an action that must be refused. */
  refused(action: Action): string {
    const result = act(this.state, action, this.ctx())
    if (result.ok) throw new Error(`${action.type} was accepted in ${this.state.phase}`)
    return result.error.reason
  }

  roll(discipline: DisciplineFace | null, difficulty: DifficultyFace): GameState {
    this.queue.push(...facesTo(discipline, difficulty))
    return this.do({ type: "roll" })
  }

  /** Roll, draw, and keep drawing until a card of the wanted type is on the table. */
  dealType(type: CardRef["type"], discipline: DisciplineFace = "cardio", difficulty: DifficultyFace = "green"): GameState {
    for (let i = 0; i < 20; i++) {
      if (this.state.phase === "turnStart") this.roll(this.state.soloDiscipline ? null : discipline, difficulty)
      if (this.state.phase === "chooseDiscipline") this.do({ type: "chooseDiscipline", discipline: discipline === "choose" ? "cardio" : discipline })
      if (this.state.phase === "chooseDifficulty") this.do({ type: "chooseDifficulty", difficulty: difficulty === "choose" ? "green" : difficulty })
      this.do({ type: "draw" })
      if (this.state.turn.card?.type === type) return this.state
      this.redeal()
    }
    throw new Error(`no ${type} card dealt`)
  }

  /** Put the current card back on top of its pile and return to the start of the turn (test-only shortcut). */
  private redeal(): void {
    const card = this.state.turn.card
    if (!card) return
    const key = `${this.state.turn.discipline}/${this.state.turn.difficulty}`
    const pile = this.state.deck[key] ?? []
    this.state = {
      ...this.state,
      phase: "ready",
      turn: { ...this.state.turn, card: null },
      deck: { ...this.state.deck, [key]: [card.id, ...pile] },
    }
  }

  player(name: string) {
    const p = this.state.players.find((x) => x.name === name)
    if (!p) throw new Error(name)
    return p
  }

  holderName(): string {
    return this.state.players.find((p) => p.id === this.state.turn.holderId)?.name ?? "?"
  }
}
