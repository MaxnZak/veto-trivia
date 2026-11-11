/*
 * A die thrown on the felt (SPEC TRV-12): a small rigid-body simulation, so
 * the throw is a real one. The die is a cube with rounded edges, which is
 * exactly eight balls at its corners: where a ball touches the table, the
 * table pushes back (a bounce, then less of one), and the felt grips it, which
 * is what turns a slide into a tumble and a tumble into a roll.
 *
 * Lengths are in dice (the die is 1 wide), the table is z = 0 and z is up.
 * Nothing here draws or decides anything: it only says where a die thrown a
 * given way is at each instant, which face it shows when it stops, and when
 * it first hit the table. Same throw in, same motion out.
 */

/**
 * The radius of the edges the die tumbles on. Sharper than the die drawn
 * (22 % seen from above): on rounder edges it rocks like a ball instead of
 * slapping down like a die, and from above the difference cannot be seen.
 */
const DIE_RADIUS = 0.12
const INNER = 0.5 - DIE_RADIUS

/** Gravity in dice per second squared: that of a large die, which falls and settles at a pace the eye can follow. */
const GRAVITY = 120
/** How much of its speed a die keeps when it bounces on felt, and below which speed it no longer bounces. */
const BOUNCE = 0.55
const BOUNCE_MIN = 1.2
/** The grip of the felt. */
const FRICTION = 0.4
/** What the pile of the felt takes from a die on it: a share of its spin and of its speed, per second. */
const ROLL_LOSS = 1.5
const SLIDE_LOSS = 0.5
/** A cube's moment of inertia is the same about every axis: mass / 6. */
const INV_INERTIA = 6

const STEP = 1 / 240
/** One frame kept every other step. */
export const FRAME_MS = 1000 / 120
const MAX_STEPS = 600
const SOLVER_PASSES = 8
/** Still for this many steps in a row: the die is at rest. */
const REST_STEPS = 20
/** A corner this close to the table is on it: a die lying still keeps its four corners down. */
const SKIN = 0.002

export interface ThrowStart {
  readonly height: number
  /** Velocity (x, y, z) and spin (around x, y, z, radians per second). */
  readonly velocity: readonly [number, number, number]
  readonly spin: readonly [number, number, number]
  /** How it is held: a unit quaternion (x, y, z, w). */
  readonly orientation: readonly [number, number, number, number]
}

export interface Tumble {
  /** Seven numbers per frame: position x, y, z, then the quaternion x, y, z, w. */
  readonly frames: Float32Array
  readonly count: number
  /** The frame of the first impact on the table, and the first frame at rest. */
  readonly landFrame: number
  readonly restFrame: number
}

const CORNERS: ReadonlyArray<readonly [number, number, number]> = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x * INNER, y * INNER, z * INNER] as const)))

/** Follows the die from the hand to rest. Null if it has not come to rest in time (it never should). */
export const tumble = (start: ThrowStart): Tumble | null => {
  let px = 0
  let py = 0
  let pz = start.height
  let [vx, vy, vz] = start.velocity
  let [wx, wy, wz] = start.spin
  let [qx, qy, qz, qw] = start.orientation
  const frames: Array<number> = []
  // Per contact: where it is from the centre (x, y, z), then the push and the grip already given this step.
  const contact = new Float64Array(8 * 7)
  let landStep = -1
  let still = 0

  for (let step = 0; step < MAX_STEPS; step++) {
    if (step % 2 === 0) frames.push(px, py, pz, qx, qy, qz, qw)

    // The corners that touch the table.
    let touching = 0
    for (const [cx, cy, cz] of CORNERS) {
      // The corner turned by the quaternion: c + 2 q × (q × c + w c).
      const tx = 2 * (qy * cz - qz * cy)
      const ty = 2 * (qz * cx - qx * cz)
      const tz = 2 * (qx * cy - qy * cx)
      const rx = cx + qw * tx + qy * tz - qz * ty
      const ry = cy + qw * ty + qz * tx - qx * tz
      const rz = cz + qw * tz + qx * ty - qy * tx
      const depth = DIE_RADIUS - (pz + rz)
      if (depth <= -SKIN) continue
      const at = touching++ * 7
      contact[at] = rx
      contact[at + 1] = ry
      contact[at + 2] = rz - DIE_RADIUS
      const closing = vz + wx * ry - wy * rx
      // The speed the table gives back: a bounce if it came in fast, and a little more if the corner has sunk in.
      contact[at + 3] = (closing < -BOUNCE_MIN ? -BOUNCE * closing : 0) + Math.min(1, (0.1 * Math.max(0, depth - SKIN)) / STEP)
      contact[at + 4] = 0
      contact[at + 5] = 0
      contact[at + 6] = 0
    }
    if (touching > 0 && landStep < 0) landStep = step
    // Gravity comes after the bounce is measured: the speed it adds in one step is not an impact.
    vz -= GRAVITY * STEP

    // Impulses, a few passes over the contacts: the table only pushes, and grips no harder than it pushes.
    for (let pass = 0; pass < SOLVER_PASSES; pass++) {
      for (let at = 0; at < touching * 7; at += 7) {
        const rx = contact[at] as number
        const ry = contact[at + 1] as number
        const rz = contact[at + 2] as number
        const pushed = contact[at + 4] as number
        const closing = vz + wx * ry - wy * rx
        const push = Math.max(0, pushed + ((contact[at + 3] as number) - closing) / (1 + INV_INERTIA * (rx * rx + ry * ry)))
        const dp = push - pushed
        contact[at + 4] = push
        vz += dp
        wx += INV_INERTIA * ry * dp
        wy -= INV_INERTIA * rx * dp

        const sx = vx + wy * rz - wz * ry
        const sy = vy + wz * rx - wx * rz
        const slip = Math.hypot(sx, sy)
        if (slip < 1e-9) continue
        const tx = sx / slip
        const ty = sy / slip
        const ax = -rz * ty
        const ay = rz * tx
        const az = rx * ty - ry * tx
        const grip = -slip / (1 + INV_INERTIA * (ax * ax + ay * ay + az * az))
        let gx = (contact[at + 5] as number) + grip * tx
        let gy = (contact[at + 6] as number) + grip * ty
        const most = FRICTION * push
        const size = Math.hypot(gx, gy)
        if (size > most) {
          gx *= most / size
          gy *= most / size
        }
        const dx = gx - (contact[at + 5] as number)
        const dy = gy - (contact[at + 6] as number)
        contact[at + 5] = gx
        contact[at + 6] = gy
        vx += dx
        vy += dy
        wx -= INV_INERTIA * rz * dy
        wy += INV_INERTIA * rz * dx
        wz += INV_INERTIA * (rx * dy - ry * dx)
      }
    }
    if (touching > 0) {
      const roll = 1 - ROLL_LOSS * STEP
      const slide = 1 - SLIDE_LOSS * STEP
      wx *= roll
      wy *= roll
      wz *= roll
      vx *= slide
      vy *= slide
    }

    px += vx * STEP
    py += vy * STEP
    pz += vz * STEP
    const h = STEP / 2
    const nx = qx + h * (wx * qw + wy * qz - wz * qy)
    const ny = qy + h * (wy * qw + wz * qx - wx * qz)
    const nz = qz + h * (wz * qw + wx * qy - wy * qx)
    const nw = qw - h * (wx * qx + wy * qy + wz * qz)
    const norm = Math.hypot(nx, ny, nz, nw)
    qx = nx / norm
    qy = ny / norm
    qz = nz / norm
    qw = nw / norm

    // At rest: lying flat on a face (how far its axes point up says so) and no longer moving.
    const flat = Math.max(Math.abs(2 * (qx * qz - qy * qw)), Math.abs(2 * (qy * qz + qx * qw)), Math.abs(1 - 2 * (qx * qx + qy * qy))) > 0.9998
    still = flat && pz < 0.51 && Math.hypot(vx, vy, vz) < 0.12 && Math.hypot(wx, wy, wz) < 0.5 ? still + 1 : 0
    if (still >= REST_STEPS) {
      frames.push(px, py, pz, qx, qy, qz, qw)
      const count = frames.length / 7
      return { frames: Float32Array.from(frames), count, landFrame: Math.floor(landStep / 2), restFrame: count - 1 }
    }
  }
  return null
}
