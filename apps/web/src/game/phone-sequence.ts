import type { GameState } from "@vet-rounds/domain"
import { useEffect, useState, type RefObject } from "react"
import { throwStyle, type ThrowStyle } from "./dice-loader"
import { endMs, ROW, throwOf, type Throw } from "./throw"

/*
 * The dice on a phone (SPEC TRV-12, TRV-21). A phone has no tray: the dice
 * are thrown where the card lies, read, then cleared away for the card
 * (components/phone-table.tsx draws it). This is the order of it:
 *   none      no dice to show: none thrown, or thrown before this screen was
 *             opened, or motion is to be reduced (the card's line says the result)
 *   shown     thrown before our eyes, and lying there. They stay for as long
 *             as a "choose" face waits for its choice
 *   clearing  the turn is ready to draw and the result has been read: the
 *             dice leave, the card comes
 *   cleared   the card is in its place
 * Nothing ever waits for it: an action that moves the turn on (drawing the
 * card under the dice, say) ends it there and then.
 */
export type PhoneStage = "none" | "shown" | "clearing" | "cleared"

/** How the dice leave: swept off the table to one side, or each one shrunk into a corner of the card, as its index. */
export const CLEARS = ["swept", "corners"] as const
export type Clear = (typeof CLEARS)[number]
/** The one the game plays (the lab at /lab shows both). */
export const GAME_CLEAR: Clear = "swept"

/** How long the dice lie there to be read once the last one has stopped. */
export const BEAT_MS = 750
/** How long each clearing lasts, the card's arrival included (styles.css). */
export const CLEAR_MS: Readonly<Record<Clear, number>> = { swept: 520, corners: 500 }

/** The time the dice are left on the table: the throw, then the beat. */
export const readMs = (plan: Throw): number => Math.max(endMs(plan), Math.max(plan.discipline?.restMs ?? 0, plan.difficulty.restMs) + BEAT_MS)

/** The dice lie on the table in these phases; any other means the turn has moved on. */
const diceOut = (state: GameState): boolean => state.phase === "ready" || state.phase === "chooseDiscipline" || state.phase === "chooseDifficulty"

/**
 * Calls `done` when the CSS animation `name` of the element ends, so that the
 * sequence keeps the time of what is seen: the lab slows it, holds it and
 * steps it with everything else. Where there is no such animation (the
 * element is hidden, the browser has none), after `ms`.
 */
export const useAfter = (el: RefObject<HTMLElement | null>, name: string, ms: number, waiting: unknown, done: () => void) => {
  useEffect(() => {
    if (!waiting) return
    let live = true
    const go = () => {
      if (live) done()
    }
    const animation = el.current?.getAnimations?.().find((a) => "animationName" in a && a.animationName === name)
    // An animation cut short (its element hidden, say) has ended all the same.
    if (animation) animation.finished.then(go, go)
    const timer = animation ? undefined : setTimeout(go, ms)
    return () => {
      live = false
      clearTimeout(timer)
    }
    // `done` only sets state: the wait is restarted by what is waited for, not by a new closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [el, name, ms, waiting])
}

interface Seen {
  readonly down: boolean
  readonly throws: number
  readonly stage: PhoneStage
  readonly plan: Throw | null
  readonly style: ThrowStyle
  /** The pack was on the table when the dice were thrown (the first throw of a game): it leaves, rather than not be there. */
  readonly pack: boolean
  /** The beat is over: the dice have been read. */
  readonly read: boolean
}

export interface PhoneDice {
  readonly stage: PhoneStage
  /** The throws seen from here: a new number is a new throw. */
  readonly throws: number
  readonly plan: Throw | null
  readonly style: ThrowStyle
  readonly pack: boolean
  /** For the table to say, with `useAfter`: the dice have been read, the clearing is over. */
  readonly onRead: () => void
  readonly onCleared: () => void
}

/** `on`: this is a phone's table. `shown`: how throws are shown, for the lab; the game leaves it to the device. */
export const usePhoneDice = (state: GameState, on: boolean, shown?: ThrowStyle): PhoneDice => {
  const down = state.turn.dice !== null
  const pack = state.phase === "turnStart" && state.log[0]?._tag === "GameStarted"
  const [seen, setSeen] = useState<Seen>({ down, throws: 0, stage: "none", plan: null, style: "still", pack, read: false })
  let now = seen
  if (seen.down !== down) {
    // A throw puts dice on a table that had none (an Escape picks them up first): it is planned here, once.
    const style = shown ?? throwStyle()
    const thrown = down && on && style !== "still" && diceOut(state)
    now = { down, throws: seen.throws + (down ? 1 : 0), stage: thrown ? "shown" : "none", plan: thrown ? throwOf(state, ROW) : null, style, pack: seen.pack, read: false }
  } else if (!down && seen.pack !== pack) now = { ...seen, pack }
  // The turn has moved on, or the screen is no longer a phone's: nothing is left of it.
  else if (seen.stage !== "none" && (!on || !diceOut(state))) now = { ...seen, stage: "none", plan: null }
  // Read, and ready to draw: the dice make room for the card.
  else if (seen.stage === "shown" && seen.read && state.phase === "ready") now = { ...seen, stage: "clearing" }
  if (now !== seen) setSeen(now)
  return {
    stage: now.stage,
    throws: now.throws,
    plan: now.plan,
    style: now.style,
    pack: now.pack,
    onRead: () => setSeen((s) => (s.stage === "shown" ? { ...s, read: true } : s)),
    onCleared: () => setSeen((s) => (s.stage === "clearing" ? { ...s, stage: "cleared" } : s)),
  }
}
