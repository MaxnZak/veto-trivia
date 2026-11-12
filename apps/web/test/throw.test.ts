import { DEFAULT_RULES, toCardRef, type GameState } from "@vet-rounds/domain"
import { act as engineAct, makeBank, startGame, type Action } from "@vet-rounds/engine"
import { describe, expect, it } from "vitest"
import { cuesFor } from "@/game/cues"
import { FRAME_MS, tumble } from "@/game/dice-physics"
import { endMs, flatMs, planAhead, planThrow, REST_TILT, ROW, throwOf, type Flight } from "@/game/throw"
import { makeCards } from "./fixtures"

/* The thrown dice (SPEC TRV-12): real physics, dressed in the result the engine chose. */

const cards = makeCards("open")
const ctx = { bank: makeBank(cards.map(toCardRef)), random: () => 0.01, now: 1_000_000 }
const play = (actions: Array<Action>): GameState => {
  const started = startGame({ playerNames: ["Yann", "Camille"], rules: DEFAULT_RULES, challenge: { mode: "spread", challengeId: "ch-short-1" } }, ctx)
  if (!started.ok) throw new Error(started.error._tag)
  return actions.reduce((state, action) => {
    const r = engineAct(state, action, ctx)
    if (!r.ok) throw new Error(r.error.reason)
    return r.state
  }, started.state)
}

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

describe("the physics of a die", () => {
  it("TRV-12 a die thrown on the felt hits it, tumbles and comes to rest flat on a face", () => {
    const rec = tumble({ height: 2, velocity: [-10, 0.5, 3], spin: [2, -9, 3], orientation: [0.1, 0.2, 0.3, 0.927] })
    if (!rec) throw new Error("never at rest")
    expect(rec.landFrame).toBeGreaterThan(0)
    expect(rec.restFrame).toBeGreaterThan(rec.landFrame)
    const last = [...rec.frames.slice((rec.count - 1) * 7)]
    // Flat: its centre half a die above the table, and it has travelled the way it was thrown.
    expect(last[2]).toBeCloseTo(0.5, 2)
    expect(last[0]).toBeLessThan(-1)
    // It never sinks into the table, and never flies off.
    for (let i = 0; i < rec.count; i++) {
      expect(rec.frames[i * 7 + 2]).toBeGreaterThan(0.48)
      expect(rec.frames[i * 7 + 2]).toBeLessThan(5)
    }
    // The same throw is the same motion.
    expect(tumble({ height: 2, velocity: [-10, 0.5, 3], spin: [2, -9, 3], orientation: [0.1, 0.2, 0.3, 0.927] })?.frames).toEqual(rec.frames)
  })
})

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

  it("TRV-12 comes from the hand, right of the tray, and is over within a second and a half", () => {
    let late = 0
    for (let seed = 1; seed <= SEEDS; seed++) {
      const plan = planThrow(seed * 104729, true)
      if (!plan.discipline) throw new Error("no discipline die")
      for (const flight of [plan.discipline, plan.difficulty]) {
        const start = frame(flight, 0)
        expect(start[0]).toBeGreaterThan(1.5)
        expect(start[2]).toBeGreaterThan(1.5)
        expect(flight.landMs).toBeGreaterThan(0)
        expect(flight.landMs).toBeLessThan(flight.restMs)
        expect(flight.restMs).toBeLessThanOrEqual(1500)
      }
      // The discipline die settles first (hardly ever no pair of throws suits, and it may not).
      if (plan.difficulty.restMs - plan.discipline.restMs < 100) late++
      // Nothing follows the throw (it is seen from above all along): the flat dice are down within a tenth of a
      // second of the last die stopping, and the dice drawn have melted into them a moment later. The whole of it.
      expect(flatMs(plan) - Math.max(plan.discipline.restMs, plan.difficulty.restMs)).toBeLessThan(100)
      expect(endMs(plan) - flatMs(plan)).toBeLessThanOrEqual(120)
      expect(endMs(plan)).toBeLessThan(1700)
      for (const flight of [plan.discipline, plan.difficulty]) expect(flight.downMs).toBeGreaterThanOrEqual(flight.restMs)
    }
    expect(late).toBeLessThan(8)
    // SEEDS throws planned: up to 200 tosses each, which takes a while when every test file runs at once.
  }, 30_000)

  it("TRV-12 is the same throw for whoever asks, and another one after an Escape", () => {
    const rolled = play([{ type: "roll" }])
    expect(throwOf(rolled)).toBe(throwOf(rolled))
    expect(planThrow(42, true)).toEqual(planThrow(42, true))
    const again = play([{ type: "roll" }, { type: "escape" }, { type: "roll" }])
    expect(throwOf(again).difficulty.frames).not.toEqual(throwOf(rolled).difficulty.frames)
  })

  it("TRV-12 a throw planned ahead, as the turn starts, is the throw the dice then make", async () => {
    const before = play([{ type: "roll" }, { type: "escape" }])
    const rolled = play([{ type: "roll" }, { type: "escape" }, { type: "roll" }])
    const plain = throwOf(rolled, ROW)
    // Another throw is asked for in between, so nothing is left of that one.
    const first = play([{ type: "roll" }])
    const direct = throwOf(first).difficulty.frames
    planAhead(before, ROW)
    // Left to its quiet moments, it gets there by itself.
    await new Promise((resolve) => setTimeout(resolve, 400))
    const ahead = throwOf(rolled, ROW)
    expect(ahead).not.toBe(plain)
    expect(ahead.difficulty.frames).toEqual(plain.difficulty.frames)
    expect(ahead.discipline?.frames).toEqual(plain.discipline?.frames)
    // Pressed before the plan is ready: what is left of it is done there and then.
    planAhead(play([]))
    expect(throwOf(first).difficulty.frames).toEqual(direct)
  })

  it("TRV-11 TRV-12 each die is heard when the physics has it hit the felt", () => {
    const before = play([])
    const after = play([{ type: "roll" }])
    const plan = throwOf(after)
    // Whatever draws the throw: three.js and the CSS die show the same one.
    for (const shown of ["three", "css"] as const) {
      expect(cuesFor(before, after, { type: "roll" }, shown).sounds).toEqual([
        { cue: "throw", delayMs: 0 },
        { cue: "land", delayMs: Math.round(plan.discipline?.landMs ?? -1) },
        { cue: "land", delayMs: Math.round(plan.difficulty.landMs) },
      ])
    }
    // A landing is a frame of the flight: the first one where the die is down on the table.
    const landed = frame(plan.difficulty, Math.round(plan.difficulty.landMs / FRAME_MS))
    expect(landed[2]).toBeLessThan(0.9)
  })
})
