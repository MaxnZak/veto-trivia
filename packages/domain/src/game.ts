import { Schema } from "effect"
import { CardRef } from "./card.ts"
import { Challenge } from "./challenge.ts"
import { Difficulty } from "./difficulty.ts"
import { Discipline } from "./discipline.ts"
import { HouseRules } from "./rules.ts"

/*
 * The full state of a game in progress. It is plain, serialisable data so the
 * web app can save it after every action and resume after a reload (SPEC JEU-94).
 * Only @vet-rounds/engine may produce a new GameState.
 */

/** Where the turn stands. Each phase allows a fixed set of actions (see engine). */
export const Phase = Schema.Literals([
  "turnStart", // waiting for the dice to be thrown (or, on a bonus, for the free pick)
  "chooseDiscipline", // a "choose" face, or a bonus question
  "chooseDifficulty",
  "ready", // discipline and difficulty known, card not drawn yet
  "question", // the holder is answering
  "monkeyPick", // the holder is choosing who gives a hint
  "monkeyJudge", // the table decides whether the hint earned a bonus question
  "stealPick", // missed: who buzzed in?
  "stealAnswer", // the stealer is answering
  "turnEnd", // answer shown to everyone, waiting for "next"
  "victory",
  "ended", // the table stopped the game before anyone won
])
export type Phase = typeof Phase.Type

export const DisciplineFace = Schema.Union([Discipline, Schema.Literal("choose")])
export type DisciplineFace = typeof DisciplineFace.Type
export const DifficultyFace = Schema.Union([Difficulty, Schema.Literal("choose")])
export type DifficultyFace = typeof DifficultyFace.Type

/** The two dice faces. `discipline` is null in a one-discipline game, where that die is not thrown. */
export const Dice = Schema.Struct({ discipline: Schema.NullOr(DisciplineFace), difficulty: DifficultyFace })
export type Dice = typeof Dice.Type

/** How a person came to face a card. It is shown on the CPD record (SPEC CPD-02). */
export const Role = Schema.Literals(["turn", "steal", "bonus"])
export type Role = typeof Role.Type

/** One answer given for oneself: by voice, typing or tapping an option. */
export const Attempt = Schema.Struct({
  pass: Schema.Boolean,
  /** Index of the option chosen on a card answered by picking, otherwise null. */
  choice: Schema.NullOr(Schema.Int),
  /** What was heard or typed, under the "say it out loud" rule; shown again at the end of the turn (SPEC REP-27). */
  heard: Schema.optionalKey(Schema.String),
  /** The oral judge's score, 0 to 1, against `need`, the bar of the card's colour (SPEC REP-22). Open cards only. */
  score: Schema.optionalKey(Schema.Number),
  need: Schema.optionalKey(Schema.Number),
})
export type Attempt = typeof Attempt.Type

export const Steal = Schema.Struct({
  /** null when nobody went for it. */
  stealerId: Schema.NullOr(Schema.String),
  result: Schema.NullOr(Schema.Literals(["correct", "wrong"])),
  attempts: Schema.Array(Attempt),
})
export type Steal = typeof Steal.Type

export const Turn = Schema.Struct({
  holderId: Schema.String,
  isBonus: Schema.Boolean,
  /** Which question of the holder's run this is: 1, 2, 3… */
  streak: Schema.Int,
  dice: Schema.NullOr(Dice),
  discipline: Schema.NullOr(Discipline),
  difficulty: Schema.NullOr(Difficulty),
  /** The pile asked for was empty and a neighbouring difficulty was dealt (SPEC JEU-72). */
  substitutedFrom: Schema.NullOr(Difficulty),
  card: Schema.NullOr(CardRef),
  monkeyUsed: Schema.Boolean,
  helperId: Schema.NullOr(Schema.String),
  escapesUsed: Schema.Int,
  result: Schema.NullOr(Schema.Literals(["correct", "wrong"])),
  answerShown: Schema.Boolean,
  attempts: Schema.Array(Attempt),
  steal: Schema.NullOr(Steal),
})
export type Turn = typeof Turn.Type

/** A card a player won, valued at the colour it was won at (SPEC BAN-25). */
export const WonCard = Schema.Struct({ cardId: Schema.String, discipline: Discipline, difficulty: Difficulty })
export type WonCard = typeof WonCard.Type

/** Every card a person actually faced: the raw material of their CPD record. */
export const HistoryEntry = Schema.Struct({
  cardId: Schema.String,
  discipline: Discipline,
  difficulty: Difficulty,
  points: Schema.Int,
  role: Role,
  outcome: Schema.Literals(["correct", "missed"]),
  /** A Monkey hint was used on this card. */
  helped: Schema.Boolean,
  at: Schema.Number,
})
export type HistoryEntry = typeof HistoryEntry.Type

export const Player = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** personKey(name): identity across sessions. */
  key: Schema.String,
  seat: Schema.Int,
  monkeys: Schema.Int,
  escapes: Schema.Int,
  answered: Schema.Int,
  correct: Schema.Int,
  cards: Schema.Array(WonCard),
  history: Schema.Array(HistoryEntry),
})
export type Player = typeof Player.Type

/* ---- table talk (SPEC JEU-83) -------------------------------------------
   Events are data, never sentences: the web app turns each into a
   translated line. */

const at = Schema.Number
export const GameEvent = Schema.Union([
  Schema.TaggedStruct("GameStarted", { at }),
  Schema.TaggedStruct("DisciplineChosen", { at, playerId: Schema.String, discipline: Discipline }),
  Schema.TaggedStruct("DifficultyChosen", { at, playerId: Schema.String, difficulty: Difficulty }),
  Schema.TaggedStruct("DifficultySubstituted", { at, requested: Difficulty, dealt: Difficulty }),
  Schema.TaggedStruct("DisciplineEmpty", { at, discipline: Discipline }),
  Schema.TaggedStruct("Escaped", { at, playerId: Schema.String }),
  Schema.TaggedStruct("MonkeyCalled", { at, playerId: Schema.String, helperId: Schema.String }),
  Schema.TaggedStruct("Answered", { at, playerId: Schema.String, pass: Schema.Boolean }),
  Schema.TaggedStruct("CardWon", { at, playerId: Schema.String, discipline: Discipline, points: Schema.Int, role: Role }),
  Schema.TaggedStruct("CardMissed", { at, playerId: Schema.String, discipline: Discipline, role: Role }),
  Schema.TaggedStruct("NothingToSteal", { at }),
  Schema.TaggedStruct("StealClaimed", { at, playerId: Schema.String }),
  Schema.TaggedStruct("NobodyStole", { at }),
  Schema.TaggedStruct("HelperRewarded", { at, helperId: Schema.String }),
  Schema.TaggedStruct("HelperNotRewarded", { at, helperId: Schema.String }),
  Schema.TaggedStruct("StreakContinues", { at, playerId: Schema.String, next: Schema.Int, limit: Schema.Int }),
  Schema.TaggedStruct("StreakCapped", { at, playerId: Schema.String, limit: Schema.Int }),
  Schema.TaggedStruct("Victory", { at, playerId: Schema.String }),
  Schema.TaggedStruct("GameEnded", { at }),
])
export type GameEvent = typeof GameEvent.Type

export const LOG_LIMIT = 60

export const GameState = Schema.Struct({
  version: Schema.Literal(1),
  session: Schema.Struct({
    /** VT-YYYYMMDD-XXXXXX, fixed at kick-off (SPEC CPD-20). */
    id: Schema.String,
    startedAt: Schema.Number,
    /** Stamped once, on victory or when the table stops (SPEC CPD-04). */
    endedAt: Schema.NullOr(Schema.Number),
  }),
  mode: Schema.Literals(["spread", "solo"]),
  /** The discipline every card is drawn from in a one-discipline game. */
  soloDiscipline: Schema.NullOr(Discipline),
  challenge: Challenge,
  rules: HouseRules,
  players: Schema.Array(Player),
  /** Seat whose regular turn it is. */
  seat: Schema.Int,
  round: Schema.Int,
  phase: Phase,
  turn: Turn,
  /** A helper who earned a free question, played before anything else. */
  pendingBonusId: Schema.NullOr(Schema.String),
  /** The holder answered right and plays again. */
  pendingStreak: Schema.NullOr(Schema.Struct({ playerId: Schema.String, streak: Schema.Int })),
  winnerId: Schema.NullOr(Schema.String),
  /** Card ids still to deal, per "discipline/difficulty" pile. */
  deck: Schema.Record(Schema.String, Schema.Array(Schema.String)),
  /** Newest first, capped at LOG_LIMIT. */
  log: Schema.Array(GameEvent),
})
export type GameState = typeof GameState.Type

/**
 * Read back a saved game, or null when it is missing, from an older version or
 * damaged. Lets the web app resume after a reload without importing Effect.
 */
export const decodeGameState = (input: unknown): GameState | null => {
  const result = Schema.decodeUnknownOption(GameState)(input)
  return result._tag === "Some" ? result.value : null
}
