import {
  CHALLENGES,
  DIFFICULTIES,
  DISCIPLINES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_NAME_MAX_LENGTH,
  SOLO_TARGETS,
  personKey,
  soloChallenge,
  type Challenge,
  type Discipline,
  type GameState,
  type HouseRules,
  type Player,
  type Turn,
} from "@vet-rounds/domain"
import { pileKey, type Context } from "./context.ts"
import { shuffle, type Random } from "./random.ts"

export type ChallengeChoice =
  | { readonly mode: "spread"; readonly challengeId: string }
  | { readonly mode: "solo"; readonly discipline: Discipline; readonly targetId: string }

export interface GameSetup {
  readonly playerNames: ReadonlyArray<string>
  readonly rules: HouseRules
  readonly challenge: ChallengeChoice
}

export type SetupError =
  | { readonly _tag: "TooFewPlayers" }
  | { readonly _tag: "TooManyPlayers" }
  | { readonly _tag: "EmptyName"; readonly seat: number }
  | { readonly _tag: "NameTooLong"; readonly seat: number }
  | { readonly _tag: "DuplicatePlayer"; readonly seat: number }
  | { readonly _tag: "UnknownChallenge" }
  | { readonly _tag: "EmptyBank" }
  | { readonly _tag: "EmptyDiscipline"; readonly discipline: Discipline }

export type SetupResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: SetupError }

/** Readable aloud: no O/0, no I/1 (SPEC CPD-20). */
const ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

export const sessionId = (at: number, random: Random): string => {
  const d = new Date(at)
  const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`
  let tail = ""
  for (let i = 0; i < 6; i++) tail += ID_ALPHABET[Math.floor(random() * ID_ALPHABET.length)]
  return `VT-${day}-${tail}`
}

export const freshTurn = (holderId: string, options: { isBonus: boolean; streak: number; discipline: Discipline | null }): Turn => ({
  holderId,
  isBonus: options.isBonus,
  streak: options.streak,
  dice: null,
  discipline: options.discipline,
  difficulty: null,
  substitutedFrom: null,
  card: null,
  monkeyUsed: false,
  helperId: null,
  escapesUsed: 0,
  result: null,
  answerShown: false,
  attempts: [],
  steal: null,
})

const validatePlayers = (names: ReadonlyArray<string>): SetupError | null => {
  if (names.length < MIN_PLAYERS) return { _tag: "TooFewPlayers" }
  if (names.length > MAX_PLAYERS) return { _tag: "TooManyPlayers" }
  const keys = new Set<string>()
  for (const [seat, raw] of names.entries()) {
    const name = raw.trim()
    if (name === "") return { _tag: "EmptyName", seat }
    if (name.length > PLAYER_NAME_MAX_LENGTH) return { _tag: "NameTooLong", seat }
    const key = personKey(name)
    if (keys.has(key)) return { _tag: "DuplicatePlayer", seat }
    keys.add(key)
  }
  return null
}

const resolveChallenge = (choice: ChallengeChoice): Challenge | null => {
  if (choice.mode === "spread") return CHALLENGES.find((c) => c.id === choice.challengeId) ?? null
  const target = SOLO_TARGETS.find((t) => t.id === choice.targetId)
  return target ? soloChallenge(target, choice.discipline) : null
}

/** Start a game: validate the setup, deal the decks and seat the first player. */
export const startGame = (setup: GameSetup, ctx: Context): SetupResult => {
  const playersError = validatePlayers(setup.playerNames)
  if (playersError) return { ok: false, error: playersError }

  const challenge = resolveChallenge(setup.challenge)
  if (!challenge) return { ok: false, error: { _tag: "UnknownChallenge" } }
  if (ctx.bank.byId.size === 0) return { ok: false, error: { _tag: "EmptyBank" } }

  const soloDiscipline = setup.challenge.mode === "solo" ? setup.challenge.discipline : null
  if (soloDiscipline && DIFFICULTIES.every((d) => (ctx.bank.byPile.get(pileKey(soloDiscipline, d))?.length ?? 0) === 0)) {
    return { ok: false, error: { _tag: "EmptyDiscipline", discipline: soloDiscipline } }
  }

  const players: Array<Player> = setup.playerNames.map((raw, seat) => {
    const name = raw.trim()
    return {
      id: `p${seat + 1}`,
      name,
      key: personKey(name),
      seat,
      monkeys: setup.rules.monkeys,
      escapes: setup.rules.escapes,
      answered: 0,
      correct: 0,
      cards: [],
      history: [],
    }
  })

  const deck: Record<string, Array<string>> = {}
  for (const discipline of DISCIPLINES) {
    for (const difficulty of DIFFICULTIES) {
      const key = pileKey(discipline, difficulty)
      deck[key] = shuffle(ctx.random, ctx.bank.byPile.get(key) ?? [])
    }
  }

  const first = players[0] as Player
  const state: GameState = {
    version: 1,
    session: { id: sessionId(ctx.now, ctx.random), startedAt: ctx.now, endedAt: null },
    mode: setup.challenge.mode,
    soloDiscipline,
    challenge,
    rules: setup.rules,
    players,
    seat: 0,
    round: 1,
    phase: "turnStart",
    turn: freshTurn(first.id, { isBonus: false, streak: 1, discipline: soloDiscipline }),
    pendingBonusId: null,
    pendingStreak: null,
    winnerId: null,
    deck,
    log: [{ _tag: "GameStarted", at: ctx.now }],
  }
  return { ok: true, state }
}
