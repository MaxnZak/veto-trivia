import type * as DiceScene from "./dice-scene"
import { loadDieFont } from "./die-paint"

/*
 * How a throw is shown (SPEC TRV-12), and the loading of what shows it.
 *   three  really thrown: the physics (throw.ts), drawn by three.js (dice-scene.ts)
 *   css    the cube of styles.css, where WebGL is not to be had, or three.js not loaded yet
 *   still  no throw at all: the device asks for reduced motion, the dice are set down
 * three.js is heavy, so it is fetched apart from the app, when a table is laid
 * (the dice tray asks for it). The service worker keeps it with the rest
 * (vite.config.ts), so a game played offline still throws real dice.
 */
export type ThrowStyle = "three" | "css" | "still"

let scene: typeof DiceScene | null = null
let asked = false
let tables = 0

const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches

/** Can this device draw the dice? Asked before fetching anything: jsdom and old browsers have no WebGL 2, some machines have it switched off. */
const canDraw = (): boolean => {
  if (typeof WebGL2RenderingContext === "undefined") return false
  try {
    return document.createElement("canvas").getContext("webgl2") !== null
  } catch {
    return false
  }
}

/** A table is laid: fetch three.js and warm it up, unless it would never be used. Returns what to call when the table is left. */
export const layDice = (): (() => void) => {
  tables++
  if (!asked && !reducedMotion() && canDraw()) {
    asked = true
    void Promise.all([import("./dice-scene"), loadDieFont()])
      .then(([loaded]) => {
        if (tables > 0 && loaded.warmUp()) scene = loaded
      })
      // Offline before the first visit ever cached it: the CSS die will do, and the next table asks again.
      .catch(() => (asked = false))
  }
  return () => {
    if (--tables > 0) return
    scene?.release()
    scene = null
    asked = false
  }
}

/** The scene, once it is ready to play a throw. */
export const diceScene = (): typeof DiceScene | null => scene

/** How a throw made now is shown. `prefer` is for the lab, which can ask for the CSS die. */
export const throwStyle = (prefer: "three" | "css" = "three"): ThrowStyle => (reducedMotion() ? "still" : prefer === "three" && scene ? "three" : "css")
