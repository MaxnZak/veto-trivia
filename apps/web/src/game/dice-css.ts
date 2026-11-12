import { EYE, LIGHT, SHADOW, TRUE_Z, type Stage } from "./dice-look"
import { FRAME_MS } from "./dice-physics"

/*
 * The thrown dice, drawn with CSS (SPEC TRV-12): what a device shows that has
 * no WebGL 2, and any device until three.js has arrived. It is the same throw
 * as the one three.js draws (dice-scene.ts), not a likeness of it: the same
 * planned flight (throw.ts) replayed frame by frame, by the same eye, under
 * the same light, over the same shadow (dice-look.ts), ending on the same
 * flat dice at the same instant.
 *
 * The die is a cube of DOM plates (components/game/die-cube.tsx). Each frame
 * writes one `matrix3d` per die, and per plate in sight how dark it is (the
 * opacity of a black shade over it) and the turn of its bevel: transforms and
 * opacities only, of elements that are layers of their own, so the browser
 * composes the frame without laying out or painting anything again. No
 * filter: one that changes has its plate drawn again at every frame.
 *
 * What CSS cannot do is round an edge: the plates are flat. Each side of the
 * cube is therefore two plates, as the flat die is two rounded squares: the
 * face, and under it by the width of the bevel the body, whose rim shows all
 * round. An edge of the cube is then a step, lit as a bevel, not a blade.
 */

/** How far from the centre of the cube the body plates and the face plates are, in dice: the rim of the flat die is 7.5 % wide (`.die-face` in styles.css). */
export const BODY_AT = 0.425
export const FACE_AT = 0.5
/**
 * The cube is a little smaller than a die, so that the body plate of a die at
 * rest, which is nearer the eye than the height drawn at its true size
 * (TRUE_Z), is seen exactly as wide as the flat die. Its face plate is nearer
 * still, and made that much smaller.
 */
export const CUBE_SCALE = (EYE + TRUE_Z - 0.5) / (EYE + BODY_AT)
export const FACE_SCALE = (EYE + TRUE_Z - 0.5 - FACE_AT * CUBE_SCALE) / (CUBE_SCALE * EYE)

type Axis = readonly [index: 0 | 1 | 2, sign: 1 | -1]
/**
 * The six sides of the cube, the landed one first, as three.js lays its
 * pictures on a box (dice-scene.ts): where each plate is turned to, and, in
 * the die's own axes (x right, y up, z towards the eye), the way it faces and
 * the way its picture's right and top point.
 */
export const PLATES: ReadonlyArray<{ readonly turn: string; readonly out: Axis; readonly right: Axis; readonly up: Axis }> = [
  { turn: "", out: [2, 1], right: [0, 1], up: [1, 1] },
  { turn: "rotateY(90deg)", out: [0, 1], right: [2, -1], up: [1, 1] },
  { turn: "rotateY(-90deg)", out: [0, -1], right: [2, 1], up: [1, 1] },
  { turn: "rotateX(90deg)", out: [1, 1], right: [0, 1], up: [2, -1] },
  { turn: "rotateX(-90deg)", out: [1, -1], right: [0, 1], up: [2, 1] },
  { turn: "rotateY(180deg)", out: [2, -1], right: [0, -1], up: [1, 1] },
]

/** How bright a colour is to the eye, as light is counted (not as it is written). */
const luminance = (hex: number): number => {
  const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * linear(((hex >> 16) & 255) / 255) + 0.7152 * linear(((hex >> 8) & 255) / 255) + 0.0722 * linear((hex & 255) / 255)
}
const SKY = luminance(LIGHT.sky) * LIGHT.soft
const GROUND = luminance(LIGHT.ground) * LIGHT.soft
const KEY = luminance(LIGHT.key) * LIGHT.strength
const LENGTH = Math.hypot(...LIGHT.from)
/** The way to the key light. */
const TO_LIGHT = [LIGHT.from[0] / LENGTH, LIGHT.from[1] / LENGTH, LIGHT.from[2] / LENGTH] as const
/** The light a plate gets, facing (x, y, z): the soft light by how much it looks up, the key light by how much it faces it (three.js's matt material). */
const lit = (x: number, y: number, z: number): number => GROUND + (SKY - GROUND) * (0.5 * z + 0.5) + KEY * Math.max(0, x * TO_LIGHT[0] + y * TO_LIGHT[1] + z * TO_LIGHT[2])
const LIT_FLAT = lit(0, 0, 1)
/**
 * How much black over a plate shows it: none for a face lying flat. Black at
 * that opacity multiplies colours as written, light multiplies them as
 * counted, hence the root. A plate facing the key light squarely would be 1 %
 * brighter than one lying flat: it is left as it is.
 */
const shade = (x: number, y: number, z: number): number => 1 - Math.min(1, (lit(x, y, z) / LIT_FLAT) ** (1 / 2.2))
/** How much of the key light runs along a face lying flat: its bevel is drawn for that much, and fades on a face turned towards the light. */
const BEVEL_FULL = Math.hypot(TO_LIGHT[0], TO_LIGHT[1])

interface Drawn {
  readonly die: HTMLElement
  readonly shadow: HTMLElement
  readonly cube: HTMLElement
  readonly bevels: ReadonlyArray<HTMLElement>
  /** The shades over the body plates, then over the face plates. */
  readonly shades: ReadonlyArray<ReadonlyArray<HTMLElement>>
}

/**
 * Plays a throw on the cubes found in the host (one `.die3d` per die thrown,
 * in the order of `stage.dice`). Returns what stops it; at the end it stops
 * by itself, as dice-scene.ts does.
 */
export const play = (stage: Stage): (() => void) => {
  const { host, size } = stage
  // Dice are placed in pixels from the top left of the window.
  Object.assign(host.style, { left: "0px", top: "0px", width: "0px", height: "0px" })
  const all = (within: Element, name: string) => [...within.querySelectorAll<HTMLElement>(name)]
  const drawn: ReadonlyArray<Drawn | null> = all(host, ".die3d").map((die, i) => {
    const shadow = die.querySelector<HTMLElement>(".die3d-shadow")
    const cube = die.querySelector<HTMLElement>(".die3d-cube")
    const at = stage.dice[i]
    if (!shadow || !cube || !at) return null
    Object.assign(die.style, { left: `${at.x}px`, top: `${at.y}px` })
    return { die, shadow, cube, bevels: all(cube, ".die3d-bevel"), shades: [all(cube, ".die3d-body > .die3d-shade"), all(cube, ".die3d-face > .die3d-shade")] }
  })
  // The rotation of the die, three rows of three: r[row * 3 + column], a column being where one of its axes points.
  const r = new Float64Array(9)
  const heights = stage.dice.map(() => 0)
  let above = -1

  const pose = (ms: number) => {
    stage.dice.forEach((flying, i) => {
      const el = drawn[i]
      if (!el) return
      const { frames, count } = flying.flight
      const at = Math.min(count - 1, Math.max(0, ms / FRAME_MS))
      const a = Math.floor(at) * 7
      const b = Math.min(count - 1, Math.floor(at) + 1) * 7
      const mix = at - Math.floor(at)
      const v = (j: number) => (frames[a + j] as number) + mix * ((frames[b + j] as number) - (frames[a + j] as number))
      const x = v(0)
      const y = v(1)
      const z = v(2)
      // Two frames are a few degrees apart at most: a straight mix of the quaternions does.
      const norm = Math.hypot(v(3), v(4), v(5), v(6))
      const qx = v(3) / norm
      const qy = v(4) / norm
      const qz = v(5) / norm
      const qw = v(6) / norm
      r[0] = 1 - 2 * (qy * qy + qz * qz)
      r[1] = 2 * (qx * qy - qz * qw)
      r[2] = 2 * (qx * qz + qy * qw)
      r[3] = 2 * (qx * qy + qz * qw)
      r[4] = 1 - 2 * (qx * qx + qz * qz)
      r[5] = 2 * (qy * qz - qx * qw)
      r[6] = 2 * (qx * qz - qy * qw)
      r[7] = 2 * (qy * qz + qx * qw)
      r[8] = 1 - 2 * (qx * qx + qy * qy)
      heights[i] = z

      // The screen's y goes down, the table's goes up: the die's matrix is mirrored on both sides. The plane of the
      // screen is the height drawn at its true size, and the element's `perspective` is the eye above it.
      const k = CUBE_SCALE
      const n = (value: number) => value.toFixed(5)
      el.cube.style.transform = `matrix3d(${n(k * (r[0] as number))},${n(-k * (r[3] as number))},${n(k * (r[6] as number))},0,${n(-k * (r[1] as number))},${n(k * (r[4] as number))},${n(-k * (r[7] as number))},0,${n(k * (r[2] as number))},${n(-k * (r[5] as number))},${n(k * (r[8] as number))},0,${n(x * size)},${n(-y * size)},${n((z - TRUE_Z) * size)},1)`
      if (shown < 0) el.die.style.visibility = "visible"

      PLATES.forEach((plate, p) => {
        const nx = plate.out[1] * (r[plate.out[0]] as number)
        const ny = plate.out[1] * (r[3 + plate.out[0]] as number)
        const nz = plate.out[1] * (r[6 + plate.out[0]] as number)
        // Seen from the eye, straight above the resting place? A plate that is not needs nothing (and is not drawn).
        if (nx * -(x + nx * BODY_AT) + ny * -(y + ny * BODY_AT) + nz * (TRUE_Z + EYE - z - nz * BODY_AT) <= 0) return
        const dark = shade(nx, ny, nz).toFixed(3)
        for (const shades of el.shades) {
          const over = shades[p]
          if (over) over.style.opacity = dark
        }
        const bevel = el.bevels[p]
        if (!bevel) return
        // The bevel is light on the side the key light comes from, along the plate: the gradient is turned to it.
        const along = (axis: (typeof plate)["right"]) => axis[1] * ((r[axis[0]] as number) * TO_LIGHT[0] + (r[3 + axis[0]] as number) * TO_LIGHT[1] + (r[6 + axis[0]] as number) * TO_LIGHT[2])
        const right = along(plate.right)
        const up = along(plate.up)
        bevel.style.transform = `rotate(${(Math.atan2(-right, -up) - Math.PI).toFixed(4)}rad)`
        bevel.style.opacity = Math.min(1, Math.hypot(right, up) / BEVEL_FULL).toFixed(3)
      })

      // Its shadow on the felt, as dice-scene.ts has it: under the die, turned as it is, bigger when it shows more
      // than one face to the table, and further to the bottom right, wider and fainter the higher the die.
      // Once the flat die is under it, its shadow is the flat die's: two would be one too dark.
      if (ms >= stage.flatMs) {
        el.shadow.style.opacity = "0"
        return
      }
      const up = [Math.abs(r[6] as number), Math.abs(r[7] as number), Math.abs(r[8] as number)]
      const side = (up.indexOf(Math.max(...up)) + 1) % 3
      const high = Math.max(0, z - 0.5)
      const spread = Math.sqrt((up[0] as number) + (up[1] as number) + (up[2] as number)) * (1 + SHADOW.grow * high)
      el.shadow.style.transform = `translate(${n((x + SHADOW.x + SHADOW.drift * high) * size)}px,${n(-(y - SHADOW.y - SHADOW.drift * high) * size)}px) rotate(${n(-Math.atan2(r[3 + side] as number, r[side] as number))}rad) scale(${n(spread)})`
      el.shadow.style.opacity = (SHADOW.opacity / (1 + SHADOW.fade * high)).toFixed(3)
    })
    // The higher die passes over the other, and its shadow falls on it.
    const top = heights.indexOf(Math.max(...heights))
    if (top !== above) {
      drawn.forEach((el, i) => el && (el.die.style.zIndex = i === top ? "1" : "0"))
      above = top
    }
  }

  let frame = 0
  let shown = -1
  let over = false
  const clear = () => {
    over = true
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame)
  }
  const tick = () => {
    if (over) return
    const ms = stage.clock()
    if (ms >= stage.endMs) {
      clear()
      stage.onEnd()
      return
    }
    // A clock held on a frame (the lab) costs nothing.
    if (ms !== shown) {
      pose(ms)
      shown = ms
    }
    frame = requestAnimationFrame(tick)
  }
  tick()
  return clear
}
