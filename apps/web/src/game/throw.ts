import type { GameState } from "@vet-rounds/domain"
import { FRAME_MS, tumble, type Tumble } from "./dice-physics"
import { whenIdle } from "./idle"

/*
 * A throw of the dice, planned before it is shown (SPEC TRV-12). The engine
 * has already chosen the faces; this only decides how the dice travel.
 *
 * Each die is really thrown (dice-physics.ts) on an empty table, then the
 * whole recording is turned and moved so that it ends where the die lies in
 * the tray, at its resting angle. A table looks the same from every side, so
 * a turned recording is still a real throw. A cube also looks the same on its
 * six faces: whichever one the physics left on top is the one the die's
 * result is painted on (`+z` of the die drawn, upright for the reader). The
 * result is never read from the motion, the motion is dressed in the result.
 *
 * Frames are in dice from the resting place: x to the right of the screen, y
 * up the screen, z towards the eye (a die at rest is at 0, 0, 0.5).
 */
export type DieName = "discipline" | "difficulty"

export interface Flight {
  /** Seven numbers per frame (dice-physics.ts), FRAME_MS apart. */
  readonly frames: Float32Array
  readonly count: number
  /** When it first hits the felt (its landing is heard), when it reads as stopped, and when it lies exactly as the flat die does. */
  readonly landMs: number
  readonly restMs: number
  readonly downMs: number
}

export interface Throw {
  /** Null in a one-discipline game, where that die is not thrown. */
  readonly discipline: Flight | null
  readonly difficulty: Flight
}

/**
 * The end of a throw drawn in the air (dice-scene.ts). It is seen from
 * straight above all along, so nothing moves at the end, and nothing waits:
 * the moment the last die lies exactly as the flat die of the tray does
 * (`flatMs`), the flat dice are put down under the ones drawn, which melt
 * into them in HANDOVER_MS. Place, size, angle, face and shadow are the same;
 * only the light on the rounded edges differs a little between the two
 * pictures, which is why it is not done in one frame.
 */
export const HANDOVER_MS = 120
export const flatMs = (plan: Throw): number => Math.max(plan.discipline?.downMs ?? 0, plan.difficulty.downMs)
export const endMs = (plan: Throw): number => flatMs(plan) + HANDOVER_MS

/** The angle a die rests at in the tray, in degrees clockwise. */
export const REST_TILT: Readonly<Record<DieName, number>> = { discipline: -7, difficulty: 5 }
/**
 * How the dice lie on a table, which the throw is planned for: where the
 * difficulty die rests from the discipline die (in dice, x to the right, y up
 * the screen), and the side the hand throws from (an angle, 0 is the right).
 */
export interface Lay {
  readonly slot: readonly [number, number]
  readonly hand: number
}
/** The tray of a wide screen: one die under the other (generously), thrown by a hand over the table, to its right. */
export const TRAY: Lay = { slot: [0, -1.8], hand: 0 }
/** A phone (phone-dice.tsx): the dice side by side where the card will lie, thrown up the screen from where the thumb is. */
export const ROW: Lay = { slot: [2, 0], hand: -Math.PI / 2 }
/** The dice come from about that far (in dice). */
const REACH: readonly [number, number] = [2.2, 4.8]
/** How far past its place a die may go before it comes back to it, in dice: the tray may be near the edge of the screen, and a die that leaves and returns is not thrown, it is lost and found. */
const OVERSHOOT = 0.5
/** A throw bounces at least this many times after it lands, each time this high (its centre, in dice; lying down it is at 0.5): seen from above, a bounce is a die that grows and leaves its shadow. */
const BOUNCES = 2
const BOUNCE_HIGH = 0.8
/** Dice closer than this (centre to centre) would be seen going through each other. */
const CLEARANCE = 1.5
/** When each die may come to rest, and how long after the first the second does. */
const REST_MS: Readonly<Record<DieName, readonly [number, number]>> = { discipline: [700, 1150], difficulty: [900, 1450] }
const REST_APART_MS = 120

type Quat = readonly [number, number, number, number]
const mul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
type Vec = readonly [number, number, number]
const turn = (q: Quat, v: Vec): Vec => {
  const [x, y, z] = mul(mul(q, [v[0], v[1], v[2], 0]), [-q[0], -q[1], -q[2], q[3]])
  return [x, y, z]
}
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const AXES: ReadonlyArray<Vec> = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
/** The rotation that takes x, y, z to three given perpendicular axes of the cube. */
const basis = (x: Vec, y: Vec, z: Vec): Quat => {
  const w = Math.sqrt(Math.max(0, 1 + x[0] + y[1] + z[2])) / 2
  if (w > 0.1) return [(y[2] - z[1]) / (4 * w), (z[0] - x[2]) / (4 * w), (x[1] - y[0]) / (4 * w), w]
  // Half turns: the axis is the one the rotation leaves in place.
  const qx = Math.sqrt(Math.max(0, 1 + x[0] - y[1] - z[2])) / 2
  const qy = Math.sqrt(Math.max(0, 1 - x[0] + y[1] - z[2])) / 2
  const qz = Math.sqrt(Math.max(0, 1 - x[0] - y[1] + z[2])) / 2
  if (qx >= qy && qx >= qz) return [qx, (x[1] + y[0]) / (4 * qx), (x[2] + z[0]) / (4 * qx), (y[2] - z[1]) / (4 * qx)]
  if (qy >= qz) return [(x[1] + y[0]) / (4 * qy), qy, (y[2] + z[1]) / (4 * qy), (z[0] - x[2]) / (4 * qy)]
  return [(x[2] + z[0]) / (4 * qz), (y[2] + z[1]) / (4 * qz), qz, (x[1] - y[0]) / (4 * qz)]
}

/** Random numbers from a seed (mulberry32): the same throw is planned the same way wherever it is asked for. */
const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** A die thrown from the hand, as the physics has it: along -x from the origin, on any face. */
const toss = (random: () => number) => {
  const u = random()
  const a = random() * 2 * Math.PI
  const b = random() * 2 * Math.PI
  const speed = 8 + random() * 4
  return tumble({
    height: 2.1 + random() * 0.7,
    // Tossed forwards and well up: seen from above, height is what makes a die grow, leave its shadow and bounce.
    // Rolling the way it goes, with some spin of its own.
    velocity: [-speed, (random() - 0.5) * 2, 6 + random() * 5],
    spin: [(random() - 0.5) * 10, -(5 + random() * 7), (random() - 0.5) * 10],
    orientation: [Math.sqrt(1 - u) * Math.sin(a), Math.sqrt(1 - u) * Math.cos(a), Math.sqrt(u) * Math.sin(b), Math.sqrt(u) * Math.cos(b)],
  })
}

/**
 * Turns a recorded throw so it ends in its place at its resting angle (`tilt`,
 * degrees clockwise), result face up and upright. Null if, turned that way, it
 * does not come from the hand, unless `anyway`.
 */
const dress = (rec: Tumble, tilt: number, hand: number, anyway = false): Flight | null => {
  const f = rec.frames
  const last = (rec.count - 1) * 7
  const end: Quat = [f[last + 3] as number, f[last + 4] as number, f[last + 5] as number, f[last + 6] as number]
  const up = AXES.reduce((best, axis) => (turn(end, axis)[2] > turn(end, best)[2] ? axis : best))
  const from = Math.atan2((f[1] as number) - (f[last + 1] as number), (f[0] as number) - (f[last] as number))
  // The face on top can be read four ways round: take the one that brings the die in from nearest the hand.
  const upright = Math.PI / 2 - (tilt * Math.PI) / 180
  let best = { off: Infinity, yaw: 0, dress: [0, 0, 0, 1] as Quat }
  for (const side of AXES) {
    if (side[0] * up[0] + side[1] * up[1] + side[2] * up[2] !== 0) continue
    const reads = turn(end, side)
    const yaw = upright - Math.atan2(reads[1], reads[0])
    const off = Math.abs(Math.atan2(Math.sin(from + yaw - hand), Math.cos(from + yaw - hand)))
    if (off < best.off) best = { off, yaw, dress: basis(cross(side, up), side, up) }
  }
  const reach = Math.hypot((f[0] as number) - (f[last] as number), (f[1] as number) - (f[last + 1] as number))
  if (!anyway && (best.off > 0.45 || reach < REACH[0] || reach > REACH[1])) return null
  let bounces = 0
  for (let i = rec.landFrame + 1; i < rec.count - 1; i++) {
    const z = f[i * 7 + 2] as number
    if (z >= BOUNCE_HIGH && z > (f[i * 7 - 5] as number) && z >= (f[i * 7 + 9] as number)) bounces++
  }
  if (!anyway && bounces < BOUNCES) return null

  // Turn and move the recording, and dress the cube; the last frames ease onto the exact resting pose.
  const world: Quat = [0, 0, Math.sin(best.yaw / 2), Math.cos(best.yaw / 2)]
  const rest: Quat = [0, 0, Math.sin((upright - Math.PI / 2) / 2), Math.cos((upright - Math.PI / 2) / 2)]
  const out = new Float32Array(rec.count * 7)
  const settle = 14
  // How far past its place it goes, along the way it was thrown.
  let past = 0
  for (let i = 0; i < rec.count; i++) {
    const at = i * 7
    const [x, y] = turn(world, [(f[at] as number) - (f[last] as number), (f[at + 1] as number) - (f[last + 1] as number), 0])
    let q = mul(mul(world, [f[at + 3] as number, f[at + 4] as number, f[at + 5] as number, f[at + 6] as number]), best.dress)
    let z = f[at + 2] as number
    const k = Math.max(0, (i - (rec.count - 1 - settle)) / settle)
    if (k > 0) {
      const sign = q[0] * rest[0] + q[1] * rest[1] + q[2] * rest[2] + q[3] * rest[3] < 0 ? -1 : 1
      const mixed = q.map((v, j) => v + k * (sign * (rest[j] as number) - v))
      const norm = Math.hypot(...mixed)
      q = [(mixed[0] as number) / norm, (mixed[1] as number) / norm, (mixed[2] as number) / norm, (mixed[3] as number) / norm]
      z += k * (0.5 - (f[last + 2] as number))
    }
    out.set([x, y, z, ...q], at)
    past = Math.max(past, -(x * Math.cos(hand) + y * Math.sin(hand)))
  }
  if (!anyway && past > OVERSHOOT) return null
  // The last frames only prove it is still: it reads as at rest a little before the recording ends.
  return { frames: out, count: rec.count, landMs: rec.landFrame * FRAME_MS, restMs: (rec.restFrame - 8) * FRAME_MS, downMs: (rec.count - 1) * FRAME_MS }
}

/** Do the two dice keep clear of each other all the way? (`b` rests `slot` away from `a`.) */
const clear = (a: Flight, b: Flight, slot: Lay["slot"]): boolean => {
  for (let i = 0; i < Math.max(a.count, b.count); i++) {
    const p = Math.min(i, a.count - 1) * 7
    const q = Math.min(i, b.count - 1) * 7
    if (Math.hypot((a.frames[p] as number) - (b.frames[q] as number) - slot[0], (a.frames[p + 1] as number) - (b.frames[q + 1] as number) - slot[1], (a.frames[p + 2] as number) - (b.frames[q + 2] as number)) < CLEARANCE) return false
  }
  return true
}

const within = (flight: Flight, die: DieName): boolean => flight.restMs >= REST_MS[die][0] && flight.restMs <= REST_MS[die][1]

/**
 * Plans a throw: dice are thrown until one suits, or two that suit each other
 * (a few dozen throws as a rule, a third of a millisecond each on a fast
 * machine, a good deal more on a phone). The discipline die comes to rest
 * first, so the eye reads one result, then the other.
 *
 * It is planned one throw at a time: each call throws once more, and gives
 * the plan once it has it. However the calls are spread in time, the plan is
 * the same: it only goes by the seed.
 */
const planner = (seed: number, both: boolean, lay: Lay): (() => Throw | null) => {
  const random = randomFrom(seed)
  // Each throw that comes from the hand, dressed as either die.
  const firsts: Array<Flight> = []
  const seconds: Array<Flight> = []
  let spare: Tumble | null = null
  let thrown = 0
  return () => {
    if (thrown++ < 200) {
      const rec = toss(random)
      if (!rec) return null
      spare ??= rec
      const difficulty = dress(rec, REST_TILT.difficulty, lay.hand)
      const discipline = both ? dress(rec, REST_TILT.discipline, lay.hand) : null
      if (difficulty && within(difficulty, "difficulty")) {
        const before = both ? firsts.find((f) => difficulty.restMs - f.restMs >= REST_APART_MS && clear(f, difficulty, lay.slot)) : null
        if (before !== undefined) return { discipline: before, difficulty }
      }
      if (discipline && within(discipline, "discipline")) {
        const after = seconds.find((f) => within(f, "difficulty") && f.restMs - discipline.restMs >= REST_APART_MS && clear(discipline, f, lay.slot))
        if (after) return { discipline, difficulty: after }
        firsts.push(discipline)
      }
      if (difficulty) seconds.push(difficulty)
      return null
    }
    // Hardly ever: nothing suited in time. Dice that come from the hand at least, whenever they stop.
    const difficulty = seconds.at(-1) ?? (spare && dress(spare, REST_TILT.difficulty, lay.hand, true))
    if (!difficulty) throw new Error("throw: the dice never came to rest")
    return { discipline: both ? (firsts.find((f) => clear(f, difficulty, lay.slot)) ?? dress(spare as Tumble, REST_TILT.discipline, lay.hand, true)) : null, difficulty }
  }
}

export const planThrow = (seed: number, both: boolean, lay: Lay = TRAY): Throw => {
  const next = planner(seed, both, lay)
  for (;;) {
    const plan = next()
    if (plan) return plan
  }
}

/** A number that names this throw of this game: the session, the turn, and the throws already made in it. */
const seedOf = (state: GameState): number => {
  const text = `${state.session.id}|${state.round}|${state.seat}|${state.turn.holderId}|${state.turn.streak}|${state.turn.escapesUsed}`
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

/** The throw last asked for: planned, or being planned (`next` throws once more). */
interface Planned {
  readonly seed: number
  readonly both: boolean
  readonly lay: Lay
  readonly next: () => Throw | null
  plan: Throw | null
  /** Calls off the quiet moment it waits for, when it is planned ahead. */
  waiting: (() => void) | null
}
let latest: Planned | null = null

const planned = (seed: number, both: boolean, lay: Lay): Planned => {
  if (latest?.seed !== seed || latest.both !== both || latest.lay !== lay) latest = { seed, both, lay, next: planner(seed, both, lay), plan: null, waiting: null }
  return latest
}

/**
 * The throw that put these dice on the table: the same for everyone who asks
 * (the table draws it, the sounds follow it), so there is one source of truth.
 * `lay` is how the dice lie on the table that shows it.
 */
export const throwOf = (state: GameState, lay: Lay = TRAY): Throw => {
  const asked = planned(seedOf(state), state.turn.dice?.discipline != null, lay)
  // Planned ahead as a rule (`planAhead`); what is left of it is done now.
  while (!asked.plan) asked.plan = asked.next()
  return asked.plan
}

/**
 * Plans the throw this turn will make, before it is made: the dice are not
 * thrown yet, but how they will travel only goes by the turn (`seedOf`), not
 * by the faces they will show. It is done in quiet moments, a few throws at a
 * time, so the press that throws the dice finds its plan ready instead of
 * working it out while the finger waits. For a table to call when a turn
 * that throws the dice starts.
 */
export const planAhead = (state: GameState, lay: Lay = TRAY): void => {
  if (state.phase !== "turnStart" || state.turn.isBonus) return
  // The discipline die is thrown unless the game has one discipline only.
  const ahead = planned(seedOf(state), state.soloDiscipline === null, lay)
  if (ahead.plan || ahead.waiting) return
  const more = () => {
    ahead.waiting = whenIdle((left) => {
      ahead.waiting = null
      // Another throw was asked for meanwhile: this one is dropped.
      if (latest !== ahead) return
      try {
        do {
          ahead.plan ??= ahead.next()
        } while (!ahead.plan && left() > 2)
      } catch {
        // Dice that never came to rest: the throw itself will say so (`throwOf`).
        return
      }
      if (!ahead.plan) more()
    })
  }
  more()
}
