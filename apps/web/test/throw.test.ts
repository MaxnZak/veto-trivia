// @vitest-environment node
import { describe, expect, it } from "vitest"
import { planThrow, REST_TILT, type Flight } from "@/game/throw"

/* The thrown dice (SPEC TRV-12): real physics, dressed in the result the engine chose. */

const frame = (flight: Flight, i: number) => [...flight.frames.slice(i * 7, i * 7 + 7)] as [number, number, number, number, number, number, number]
/** Where a direction of the die drawn points on the table, by its quaternion. */
const turned = ([, , , x, y, z, w]: ReturnType<typeof frame>, [a, b, c]: readonly [number, number, number]) => {
  const tx = 2 * (y * c - z * b)
  const ty = 2 * (z * a - x * c)
  const tz = 2 * (x * b - y * a)
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx] as const
}

/** Throws planned per test: enough to meet the rare cases, few enough to stay fast when every test file runs at once. */
const SEEDS = 60

describe("a planned throw", () => {
  it("TRV-12 always ends on the face the engine chose: result face up and upright, the die in its place", () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const plan = planThrow(seed * 7919, seed % 4 !== 0)
      for (const die of ["discipline", "difficulty"] as const) {
        const flight = plan[die]
        if (!flight) continue
        const end = frame(flight, flight.count - 1)
        expect(end.slice(0, 3).map((v) => Math.round(v * 1e4) / 1e4)).toEqual([0, 0, 0.5])
        // The result is painted on +z of the die drawn (dice-scene.ts): it faces the eye...
        const up = turned(end, [0, 0, 1])
        expect(up[2]).toBeCloseTo(1, 5)
        // ...and reads upright, at the angle the flat die rests at (degrees clockwise).
        const reads = turned(end, [0, 1, 0])
        expect((Math.atan2(reads[0], reads[1]) * 180) / Math.PI).toBeCloseTo(REST_TILT[die], 3)
      }
    }
  })

})
