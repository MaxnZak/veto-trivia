import type { DieSide } from "@/components/game/die"
import type { Flight } from "./throw"

/*
 * What a thrown die looks like, whoever draws it (SPEC TRV-12): three.js
 * (dice-scene.ts) or the CSS cube (dice-css.ts). The eye, the light and the
 * shadow are written once, here, so the two pictures of a throw stay the same
 * picture. Lengths are in dice; nothing here needs three.js or the DOM.
 */

/** The die seen from above has corners of 22 % (styles.css). */
export const RADIUS = 0.22
/**
 * How far above a die at rest the eye is, in dice. Near, so that height shows
 * as size (a die thrown three dice high is half as big again) and a die on
 * its way in shows its sides; any nearer and the sides of a die would bulge.
 */
export const EYE = 9
/**
 * The height at which things are drawn at their true size: where a die at
 * rest is widest, just under its rounded top edges. Its outline is then the
 * flat die's.
 */
export const TRUE_Z = 1 - RADIUS

/**
 * Soft light from above (the sides of a die get the duller light of the
 * table) and one key light from the top left, a touch warm. Their strengths
 * were measured, not guessed: together they show a face lying flat at its own
 * colours, those of the flat die. The soft light is the stronger and the key
 * light well to the side, so the edges of a die at rest are lit as the flat
 * die's bevel is: light to the top left, dull (not dark) to the bottom right.
 */
export const LIGHT = { sky: 0xffffff, ground: 0xc4b99a, soft: 1.9, key: 0xfffdf8, strength: 1.45, from: [-7.9, 7.9, 24] } as const

/**
 * The shadow of a die, as the flat die has it (`.die-shadow` in styles.css):
 * the die's own shape in black, blurred by 7 % of its width, set 3.5 % to the
 * right and 6 % down, at 43 %. Up in the air it is further off, wider and
 * fainter, by these much per die of height.
 */
export const SHADOW = { blur: 0.07, x: 0.035, y: 0.06, opacity: 0.43, drift: 0.2, grow: 0.1, fade: 0.55 } as const

export interface FlyingDie {
  readonly flight: Flight
  /** Its six faces; the first is the one it lands on. */
  readonly sides: ReadonlyArray<DieSide>
  /** Where it comes to rest: its centre, in pixels from the top left of the window. */
  readonly x: number
  readonly y: number
}

export interface Stage {
  /** The element the dice are drawn in. It is fixed to the window; its place and size are set by whoever draws. */
  readonly host: HTMLElement
  /** The width of a die, in pixels. */
  readonly size: number
  readonly dice: ReadonlyArray<FlyingDie>
  /** The time of the throw, in milliseconds since it left the hand. */
  readonly clock: () => number
  /** When the flat dice are put down under the dice drawn, which lie exactly there (throw.ts), and when the picture has melted into them. */
  readonly flatMs: number
  readonly endMs: number
  readonly onEnd: () => void
}
