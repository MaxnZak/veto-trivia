import type * as DiceScene from "./dice-scene"
import { loadDieFont } from "./die-paint"
import { idle } from "./idle"

/*
 * How a throw is shown (SPEC TRV-12), and the loading of what shows it.
 *   three  really thrown: the physics (throw.ts), drawn by three.js (dice-scene.ts)
 *   css    the cube of styles.css, where WebGL is not to be had, or three.js not loaded yet
 *   still  no throw at all: the device asks for reduced motion, the dice are set down
 * three.js is heavy, so it is fetched apart from the app, and only by the
 * screens that throw dice: they ask for it as they open (`fetchDice`), well
 * before the first throw, since a throw made while it is still on its way is
 * the CSS die's. The service worker keeps it with the rest (vite.config.ts),
 * so a game played offline still throws real dice.
 *
 * Building the dice is work a slow device would show (a context, eleven
 * pictures, shaders): it is done in quiet moments, the heavy part once the
 * table is still, so the shuffle a game opens with is never held up. And the
 * dice built are kept a few seconds after the last table that used them is
 * gone: a tablet turned round changes tables (tray, phone) without building
 * them again.
 */
export type ThrowStyle = "three" | "css" | "still"
/** Where the loading is: nothing asked, on its way, ready to throw, or never to be had here (no WebGL, reduced motion). */
export type DiceStatus = "idle" | "loading" | "ready" | "unavailable"

let scene: typeof DiceScene | null = null
let fetched: Promise<typeof DiceScene | null> | null = null
let ready: Promise<void> = Promise.resolve()
let asked = false
let tables = 0
/** Counts the times the dice were asked for or given back: a build that finds another number is no longer wanted. */
let turn = 0
/** The dice are kept this long after the last table is left. */
const LINGER_MS = 5000
let leaving: ReturnType<typeof setTimeout> | null = null
let status: DiceStatus = "idle"
const watchers = new Set<() => void>()

/** Why the dice are unavailable on this device, for the lab to say. */
let reason: string | null = null
/** Why three.js cannot draw the dice here, when it cannot. */
export const diceUnavailableReason = (): string | null => reason

const set = (next: DiceStatus) => {
  if (status === next) return
  status = next
  for (const tell of watchers) tell()
}

const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches

/** Can this device draw the dice? Asked before fetching anything: jsdom and old browsers have no WebGL 2, some machines have it switched off. */
const canDraw = (): boolean => {
  if (typeof WebGL2RenderingContext === "undefined") return false
  try {
    const gl = document.createElement("canvas").getContext("webgl2")
    // It was only asked for to know: given back at once, a browser has few of them to give.
    gl?.getExtension("WEBGL_lose_context")?.loseContext()
    return gl !== null
  } catch {
    return false
  }
}

/**
 * Starts fetching three.js and the font of the faces, unless they would never
 * be used. For a screen with dice to call as it opens, before its table is
 * even drawn: nothing is built yet (`layDice` does that), the files are just
 * on their way. Null where the dice cannot be drawn.
 */
export const fetchDice = (): Promise<typeof DiceScene | null> => {
  if (fetched) return fetched
  if (reducedMotion() || !canDraw()) {
    reason = reducedMotion() ? "motion" : typeof WebGL2RenderingContext === "undefined" ? "no-webgl2" : "webgl2-refused"
    set("unavailable")
    return Promise.resolve(null)
  }
  if (status === "idle") set("loading")
  const fetching: Promise<typeof DiceScene | null> = Promise.all([import("./dice-scene"), loadDieFont()]).then(
    ([loaded]) => loaded,
    () => {
      // Offline before the first visit ever cached it: the CSS die will do, and the next table asks again.
      if (fetched === fetching) fetched = null
      if (!scene) set("idle")
      return null
    },
  )
  fetched = fetching
  return fetching
}

/** How long the heavy part of building the dice waits for the table to be still, at most. */
const STILL_WAIT_MS = 4000
/** Is something being played on the page (a shuffle, a throw, a card turned over)? What never ends (a spinner) does not count. */
const moving = (): boolean => typeof document.getAnimations === "function" && document.getAnimations().some((a) => a.playState === "running" && Number.isFinite(Number(a.effect?.getComputedTiming().endTime ?? Infinity)))
/** Settles once nothing is being played, or after STILL_WAIT_MS: the dice are wanted all the same. */
const still = async (): Promise<void> => {
  const until = performance.now() + STILL_WAIT_MS
  while (moving() && performance.now() < until) await new Promise((resolve) => setTimeout(resolve, 120))
}

/** A table is laid: build the dice and warm them up once they are fetched, without holding the table up. Returns what to call when the table is left. */
export const layDice = (): (() => void) => {
  tables++
  // Left a moment ago (a tablet turned round, say): the dice are still there.
  if (leaving !== null) {
    clearTimeout(leaving)
    leaving = null
  }
  if (!asked) {
    asked = true
    const mine = ++turn
    const fetching = fetchDice()
    // Fetched for an earlier table, to be built again for this one.
    if (status === "idle") set("loading")
    ready = fetching.then(async (loaded) => {
      if (!loaded || turn !== mine) return
      const built = await loaded.warmUpGently(idle, still)
      // Given back while they were being built.
      if (turn !== mine) return
      scene = built ? loaded : null
      if (!scene) reason = `start: ${loaded.lastWarmUpError() ?? "?"}`
      set(scene ? "ready" : "unavailable")
    })
  }
  return () => {
    if (--tables > 0) return
    leaving = setTimeout(() => {
      leaving = null
      turn++
      scene = null
      asked = false
      // Whatever is built, or half built.
      void fetched?.then((loaded) => {
        if (!asked) loaded?.release()
      })
      if (status === "ready" || status === "loading") set("idle")
    }, LINGER_MS)
  }
}

/** The scene, once it is ready to play a throw. */
export const diceScene = (): typeof DiceScene | null => scene

/** How a throw made now is shown. `prefer` is for the lab, which can ask for the CSS die. */
export const throwStyle = (prefer: "three" | "css" = "three"): ThrowStyle => (reducedMotion() ? "still" : prefer === "three" && scene ? "three" : "css")

/** For the lab, which says what it throws with, and waits for three.js rather than throw the CSS die unasked. */
export const diceStatus = (): DiceStatus => status
export const watchDice = (tell: () => void): (() => void) => {
  watchers.add(tell)
  return () => watchers.delete(tell)
}
/** Settles once the dice asked for by the table laid are ready, or known not to be. */
export const diceSettled = (): Promise<void> => ready
