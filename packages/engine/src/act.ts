import {
  DIFFICULTIES,
  LOG_LIMIT,
  POINTS,
  TRIES,
  type CardRef,
  type Difficulty,
  type Discipline,
  type GameEvent,
  type GameState,
  type Phase,
  type Player,
  type Role,
} from "@vet-rounds/domain"
import { pileKey, type Context } from "./context.ts"
import { DIFFICULTY_DIE, DISCIPLINE_DIE } from "./dice.ts"
import { draftOf, type Draft } from "./draft.ts"
import { isComplete } from "./progress.ts"
import { pick, shuffle } from "./random.ts"
import { freshTurn } from "./setup.ts"

/*
 * Every rule of the game lives here. act() is pure: it never changes the state
 * it is given, and the same state, action and context always give the same result.
 *
 * Each action names the phases it is legal in. Anything else is refused with
 * IllegalAction rather than ignored, so a UI bug shows up instead of corrupting a game.
 */

export type Action =
  | { readonly type: "roll" }
  | { readonly type: "beginBonusChoice" }
  | { readonly type: "chooseDiscipline"; readonly discipline: Discipline }
  | { readonly type: "chooseDifficulty"; readonly difficulty: Difficulty }
  | { readonly type: "draw" }
  | { readonly type: "escape" }
  | { readonly type: "callMonkey" }
  | { readonly type: "pickHelper"; readonly helperId: string }
  | { readonly type: "cancelMonkey" }
  | { readonly type: "showAnswer" }
  /** An answer the player gave for themselves (voice, typing or tapping), already scored by the judge. */
  | {
      readonly type: "recordAttempt"
      readonly pass: boolean
      readonly choice: number | null
      /** Under the "say it out loud" rule: what was heard or typed, and the judge's score against its bar. */
      readonly heard?: string | undefined
      readonly score?: number | undefined
      readonly need?: number | undefined
    }
  /** The verdict on the person answering: the holder in "question", the stealer in "stealAnswer". */
  | { readonly type: "judge"; readonly correct: boolean }
  | { readonly type: "pickStealer"; readonly stealerId: string }
  | { readonly type: "noSteal" }
  | { readonly type: "judgeHelper"; readonly helped: boolean }
  | { readonly type: "next" }
  | { readonly type: "endGame" }

export type ActError = { readonly _tag: "IllegalAction"; readonly action: Action["type"]; readonly phase: Phase; readonly reason: string }

export type ActResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: ActError }

type S = Draft<GameState>

class Illegal {
  readonly reason: string
  constructor(reason: string) {
    this.reason = reason
  }
}

const refuse = (reason: string): never => {
  throw new Illegal(reason)
}

const requirePhase = (s: S, ...phases: ReadonlyArray<Phase>): void => {
  if (!phases.includes(s.phase)) refuse(`allowed in ${phases.join(", ")}`)
}

const player = (s: S, id: string | null): Draft<Player> => s.players.find((p) => p.id === id) ?? refuse(`unknown player ${id}`)
const holder = (s: S): Draft<Player> => player(s, s.turn.holderId)

const log = (s: S, event: GameEvent): void => {
  s.log.unshift(event as Draft<GameEvent>)
  if (s.log.length > LOG_LIMIT) s.log.length = LOG_LIMIT
}

const currentCard = (s: S): Draft<CardRef> => s.turn.card ?? refuse("no card on the table")

/** Tries the person on the spot gets at the current card (SPEC REP-22, REP-25). */
export const triesFor = (card: CardRef): number => (card.type === "open" ? TRIES.open : TRIES.closed)

const resolveChoices = (s: S): void => {
  if (!s.turn.discipline) s.phase = "chooseDiscipline"
  else if (!s.turn.difficulty) s.phase = "chooseDifficulty"
  else s.phase = "ready"
}

/** Take a card from a pile, reshuffling the pile from the bank once it runs out (SPEC JEU-70, JEU-71). */
const takeFromPile = (s: S, ctx: Context, discipline: Discipline, difficulty: Difficulty): string | null => {
  const key = pileKey(discipline, difficulty)
  let pile = s.deck[key] ?? []
  if (pile.length === 0) {
    pile = shuffle(ctx.random, ctx.bank.byPile.get(key) ?? [])
    s.deck[key] = pile
  }
  return pile.pop() ?? null
}

const startAnswering = (s: S, card: CardRef): void => {
  s.turn.card = card
  s.turn.attempts = []
  s.turn.answerShown = false
  s.turn.steal = null
  s.turn.result = null
  s.phase = "question"
}

/** Deal the card; an empty pile falls back to the nearest difficulty, and says so (SPEC JEU-72). */
const draw = (s: S, ctx: Context): void => {
  const discipline = s.turn.discipline ?? refuse("no discipline")
  const wanted = s.turn.difficulty ?? refuse("no difficulty")
  const order = [...DIFFICULTIES].sort(
    (a, b) => Math.abs(DIFFICULTIES.indexOf(a) - DIFFICULTIES.indexOf(wanted)) - Math.abs(DIFFICULTIES.indexOf(b) - DIFFICULTIES.indexOf(wanted)),
  )
  for (const difficulty of order) {
    const id = takeFromPile(s, ctx, discipline, difficulty)
    const card = id ? ctx.bank.byId.get(id) : undefined
    if (!card) continue
    if (difficulty !== wanted) {
      s.turn.substitutedFrom = wanted
      s.turn.difficulty = difficulty
      log(s, { _tag: "DifficultySubstituted", at: ctx.now, requested: wanted, dealt: difficulty })
    }
    startAnswering(s, card)
    return
  }
  log(s, { _tag: "DisciplineEmpty", at: ctx.now, discipline })
  if (s.mode === "solo") refuse("the game's only discipline has no cards")
  s.turn.discipline = null
  s.phase = "chooseDiscipline"
}

const finishTurn = (s: S): void => {
  s.turn.answerShown = true
  s.phase = "turnEnd"
}

const victory = (s: S, ctx: Context, winner: Draft<Player>): void => {
  s.winnerId = winner.id
  s.phase = "victory"
  s.session.endedAt ??= ctx.now
  log(s, { _tag: "Victory", at: ctx.now, playerId: winner.id })
}

const face = (s: S, p: Draft<Player>, card: Draft<CardRef>, role: Role, correct: boolean, ctx: Context): void => {
  p.answered++
  p.history.push({
    cardId: card.id,
    discipline: s.turn.discipline ?? card.discipline,
    difficulty: s.turn.difficulty ?? card.difficulty,
    points: POINTS[s.turn.difficulty ?? card.difficulty],
    role,
    outcome: correct ? "correct" : "missed",
    helped: s.turn.monkeyUsed && role !== "steal",
    at: ctx.now,
  })
}

/** Credit a card at the colour it was played at. Returns true when it wins the game. */
const award = (s: S, p: Draft<Player>, role: Role, ctx: Context): boolean => {
  const card = currentCard(s)
  const discipline = s.turn.discipline ?? card.discipline
  const difficulty = s.turn.difficulty ?? card.difficulty
  p.correct++
  p.cards.push({ cardId: card.id, discipline, difficulty })
  log(s, { _tag: "CardWon", at: ctx.now, playerId: p.id, discipline, points: POINTS[difficulty], role })
  if (isComplete(s as GameState, p as Player)) {
    victory(s, ctx, p)
    return true
  }
  return false
}

/**
 * A two-option card answered wrong has nothing left to steal: the other option is
 * now obvious. Only when an option was actually picked (SPEC JEU-23).
 */
export const answerGivenAway = (state: GameState): boolean => {
  const card = state.turn.card
  return !!card && card.optionCount === 2 && state.turn.attempts.some((a) => a.choice !== null)
}

/** Would a miss right now put the card up for grabs? (SPEC JEU-20, JEU-25) */
export const stealAhead = (state: GameState): boolean =>
  state.rules.stealOnMiss && state.players.length > 1 && !state.turn.answerShown && !answerGivenAway(state)

const judgeHolder = (s: S, correct: boolean, ctx: Context): void => {
  const p = holder(s)
  const card = currentCard(s)
  const role: Role = s.turn.isBonus ? "bonus" : "turn"
  s.turn.result = correct ? "correct" : "wrong"
  face(s, p, card, role, correct, ctx)

  if (correct) {
    if (award(s, p, role, ctx)) return
    const limit = s.rules.streakLimit
    if (!s.turn.isBonus && limit > 1) {
      if (s.turn.streak >= limit) log(s, { _tag: "StreakCapped", at: ctx.now, playerId: p.id, limit })
      else {
        s.pendingStreak = { playerId: p.id, streak: s.turn.streak + 1 }
        log(s, { _tag: "StreakContinues", at: ctx.now, playerId: p.id, next: s.turn.streak + 1, limit })
      }
    }
    // A bonus question never earns another bonus (SPEC JEU-34).
    if (s.turn.monkeyUsed && s.turn.helperId && !s.turn.isBonus) {
      s.phase = "monkeyJudge"
      return
    }
    finishTurn(s)
    return
  }

  log(s, { _tag: "CardMissed", at: ctx.now, playerId: p.id, discipline: s.turn.discipline ?? card.discipline, role })
  if (stealAhead(s as GameState)) {
    s.phase = "stealPick"
    return
  }
  if (s.rules.stealOnMiss && s.players.length > 1 && !s.turn.answerShown) log(s, { _tag: "NothingToSteal", at: ctx.now })
  finishTurn(s)
}

const judgeStealer = (s: S, correct: boolean, ctx: Context): void => {
  const steal = s.turn.steal ?? refuse("no steal in progress")
  const p = player(s, steal.stealerId)
  const card = currentCard(s)
  steal.result = correct ? "correct" : "wrong"
  face(s, p, card, "steal", correct, ctx)
  if (correct) {
    if (award(s, p, "steal", ctx)) return
  } else {
    log(s, { _tag: "CardMissed", at: ctx.now, playerId: p.id, discipline: s.turn.discipline ?? card.discipline, role: "steal" })
  }
  finishTurn(s)
}

const newTurn = (s: S, playerId: string, options: { isBonus: boolean; streak: number }): void => {
  s.turn = freshTurn(playerId, { ...options, discipline: s.soloDiscipline }) as Draft<GameState["turn"]>
  s.phase = "turnStart"
}

/** Order after a turn: a helper's bonus question, then the holder's streak, then the next seat (SPEC JEU-35). */
const next = (s: S): void => {
  if (s.pendingBonusId) {
    const id = s.pendingBonusId
    s.pendingBonusId = null
    newTurn(s, id, { isBonus: true, streak: 1 })
    return
  }
  if (s.pendingStreak) {
    const { playerId, streak } = s.pendingStreak
    s.pendingStreak = null
    newTurn(s, playerId, { isBonus: false, streak })
    return
  }
  s.seat = (s.seat + 1) % s.players.length
  if (s.seat === 0) s.round++
  newTurn(s, (s.players[s.seat] as Draft<Player>).id, { isBonus: false, streak: 1 })
}

/** Helps are spent before anything has been revealed or answered (SPEC JEU-30, JEU-40). */
const requireUntouched = (s: S): void => {
  if (s.turn.answerShown) refuse("the answer has been shown")
  if (s.turn.attempts.length > 0) refuse("an answer has already been given")
}

const apply = (s: S, action: Action, ctx: Context): void => {
  switch (action.type) {
    case "roll": {
      requirePhase(s, "turnStart")
      if (s.turn.isBonus) refuse("a bonus question is chosen, not rolled")
      const disciplineFace = s.soloDiscipline ? null : pick(ctx.random, DISCIPLINE_DIE)
      const difficultyFace = pick(ctx.random, DIFFICULTY_DIE)
      s.turn.dice = { discipline: disciplineFace, difficulty: difficultyFace }
      s.turn.discipline = s.soloDiscipline ?? (disciplineFace === "choose" ? null : disciplineFace)
      s.turn.difficulty = difficultyFace === "choose" ? null : difficultyFace
      resolveChoices(s)
      return
    }
    case "beginBonusChoice":
      requirePhase(s, "turnStart")
      if (!s.turn.isBonus) refuse("only a bonus question is chosen freely")
      resolveChoices(s)
      return
    case "chooseDiscipline":
      requirePhase(s, "chooseDiscipline")
      s.turn.discipline = action.discipline
      log(s, { _tag: "DisciplineChosen", at: ctx.now, playerId: s.turn.holderId, discipline: action.discipline })
      resolveChoices(s)
      return
    case "chooseDifficulty":
      requirePhase(s, "chooseDifficulty")
      s.turn.difficulty = action.difficulty
      log(s, { _tag: "DifficultyChosen", at: ctx.now, playerId: s.turn.holderId, difficulty: action.difficulty })
      resolveChoices(s)
      return
    case "draw":
      requirePhase(s, "ready")
      draw(s, ctx)
      return
    case "escape": {
      requirePhase(s, "ready", "question")
      requireUntouched(s)
      const p = holder(s)
      if (p.escapes <= 0) refuse("no escapes left")
      p.escapes--
      s.turn.escapesUsed++
      // The card seen is burned for the game: it was already taken from its pile (SPEC JEU-41).
      s.turn.card = null
      s.turn.dice = null
      s.turn.discipline = s.soloDiscipline
      s.turn.difficulty = null
      s.turn.substitutedFrom = null
      s.turn.monkeyUsed = false
      s.turn.helperId = null
      s.turn.attempts = []
      s.phase = "turnStart"
      log(s, { _tag: "Escaped", at: ctx.now, playerId: p.id })
      return
    }
    case "callMonkey": {
      requirePhase(s, "question")
      requireUntouched(s)
      if (s.turn.monkeyUsed) refuse("one Monkey per question")
      if (holder(s).monkeys <= 0) refuse("no Monkeys left")
      if (s.players.length < 2) refuse("a Monkey needs another player")
      s.phase = "monkeyPick"
      return
    }
    case "pickHelper": {
      requirePhase(s, "monkeyPick")
      const p = holder(s)
      const helper = player(s, action.helperId)
      if (helper.id === p.id) refuse("a player cannot help themselves")
      p.monkeys--
      s.turn.monkeyUsed = true
      s.turn.helperId = helper.id
      s.phase = "question"
      log(s, { _tag: "MonkeyCalled", at: ctx.now, playerId: p.id, helperId: helper.id })
      return
    }
    case "cancelMonkey":
      requirePhase(s, "monkeyPick")
      s.phase = "question"
      return
    case "showAnswer":
      requirePhase(s, "question")
      s.turn.answerShown = true
      return
    case "recordAttempt": {
      requirePhase(s, "question", "stealAnswer")
      if (s.turn.answerShown) refuse("the answer has been shown")
      const card = currentCard(s)
      const tries = s.phase === "stealAnswer" ? (s.turn.steal ?? refuse("no steal")).attempts : s.turn.attempts
      if (tries.length >= triesFor(card)) refuse("no tries left")
      tries.push({
        pass: action.pass,
        choice: action.choice,
        ...(action.heard !== undefined ? { heard: action.heard } : {}),
        ...(action.score !== undefined ? { score: action.score } : {}),
        ...(action.need !== undefined ? { need: action.need } : {}),
      })
      const who = s.phase === "stealAnswer" ? (s.turn.steal?.stealerId ?? s.turn.holderId) : s.turn.holderId
      log(s, { _tag: "Answered", at: ctx.now, playerId: who, pass: action.pass })
      return
    }
    case "judge":
      requirePhase(s, "question", "stealAnswer")
      if (s.phase === "question") judgeHolder(s, action.correct, ctx)
      else judgeStealer(s, action.correct, ctx)
      return
    case "pickStealer": {
      requirePhase(s, "stealPick")
      const stealer = player(s, action.stealerId)
      if (stealer.id === s.turn.holderId) refuse("the holder cannot steal their own card")
      s.turn.steal = { stealerId: stealer.id, result: null, attempts: [] }
      s.phase = "stealAnswer"
      log(s, { _tag: "StealClaimed", at: ctx.now, playerId: stealer.id })
      return
    }
    case "noSteal":
      requirePhase(s, "stealPick")
      s.turn.steal = { stealerId: null, result: null, attempts: [] }
      log(s, { _tag: "NobodyStole", at: ctx.now })
      finishTurn(s)
      return
    case "judgeHelper": {
      requirePhase(s, "monkeyJudge")
      const helperId = s.turn.helperId ?? refuse("no helper")
      if (action.helped) {
        s.pendingBonusId = helperId
        log(s, { _tag: "HelperRewarded", at: ctx.now, helperId })
      } else log(s, { _tag: "HelperNotRewarded", at: ctx.now, helperId })
      finishTurn(s)
      return
    }
    case "next":
      requirePhase(s, "turnEnd")
      next(s)
      return
    case "endGame":
      if (s.phase === "victory" || s.phase === "ended") refuse("the game is already over")
      s.phase = "ended"
      s.session.endedAt ??= ctx.now
      log(s, { _tag: "GameEnded", at: ctx.now })
      return
  }
}

/** Apply one action. The input state is never modified. */
export const act = (state: GameState, action: Action, ctx: Context): ActResult => {
  const draft = draftOf(state)
  try {
    apply(draft, action, ctx)
  } catch (e) {
    if (e instanceof Illegal) return { ok: false, error: { _tag: "IllegalAction", action: action.type, phase: state.phase, reason: e.reason } }
    throw e
  }
  return { ok: true, state: draft as GameState }
}

/** What happens after the last recorded attempt: book it, try again, or count it as a miss (SPEC REP-22). */
export const attemptOutcome = (state: GameState): "pass" | "retry" | "fail" | null => {
  const card = state.turn.card
  const tries = state.phase === "stealAnswer" ? state.turn.steal?.attempts : state.turn.attempts
  const last = tries?.at(-1)
  if (!card || !tries || !last) return null
  if (last.pass) return "pass"
  return tries.length < triesFor(card) ? "retry" : "fail"
}
