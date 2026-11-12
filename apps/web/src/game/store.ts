import { decodeGameState, type GameState } from "@vet-rounds/domain"
import { act, type Action, type Bank, type GameSetup } from "@vet-rounds/engine"
import { useSyncExternalStore } from "react"
import { deferredWrite } from "@/lib/persist"
import type { BankSource } from "./cards"

/*
 * The game in progress. It lives outside React so it survives navigation, and
 * it is saved after every action so a reload or a crash resumes the game
 * (SPEC JEU-94). Only engine actions change it.
 */

export interface SavedGame {
  readonly source: BankSource
  /** Kept to offer "play again" with the same table and rules. */
  readonly setup: GameSetup
  readonly state: GameState
}

const KEY = "vet-rounds.game.v1"
const listeners = new Set<() => void>()

const read = (): SavedGame | null => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<SavedGame> | null
    const state = raw ? decodeGameState(raw.state) : null
    return raw && state && (raw.source === "full" || raw.source === "demo") && raw.setup ? { source: raw.source, setup: raw.setup, state } : null
  } catch {
    return null
  }
}

let current: SavedGame | null = typeof localStorage === "undefined" ? null : read()
/** The state of a game started on this screen, until its first action. Never saved: a reload forgets it. */
let fresh: GameState | null = null

const persist = () => {
  try {
    if (current) localStorage.setItem(KEY, JSON.stringify(current))
    else localStorage.removeItem(KEY)
  } catch {
    // storage full or unavailable: the game goes on, it just will not survive a reload
  }
}
const saving = deferredWrite(persist)

/**
 * The screen is told first; the save waits for an idle moment (one write for
 * several quick actions) and is flushed when the page is hidden or closed.
 * Clearing is written at once: a game removed on sign-out must not linger.
 */
const write = (next: SavedGame | null) => {
  current = next
  for (const l of listeners) l()
  if (next) saving.request()
  else {
    saving.cancel()
    persist()
  }
}

export const gameStore = {
  get: (): SavedGame | null => current,
  start: (game: SavedGame) => {
    fresh = game.state
    write(game)
  },
  clear: () => write(null),
  /** Apply an engine action. Returns the reason when the engine refuses it. */
  dispatch: (action: Action, bank: Bank): string | null => {
    if (!current) return "no game"
    const result = act(current.state, action, { bank, random: Math.random, now: Date.now() })
    if (!result.ok) return result.error.reason
    write({ ...current, state: result.state })
    return null
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export const useSavedGame = (): SavedGame | null => useSyncExternalStore(gameStore.subscribe, gameStore.get, () => null)

/** True from the moment a game is started here until its first action: the time to shuffle the deck. */
export const useFreshGame = (): boolean => useSyncExternalStore(gameStore.subscribe, () => current !== null && current.state === fresh, () => false)
