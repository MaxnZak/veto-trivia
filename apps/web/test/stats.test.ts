// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fakeServer } from "./app"

/* Calibration counters on the device (SPEC ADM-15): gathered, batched, never counted twice. */

vi.mock("@/lib/supabase", () => ({ accessToken: () => Promise.resolve("t") }))
const { countingAccount, flushStats, statsOutbox } = await import("@/stats/outbox")

beforeEach(() => statsOutbox.claim("nobody"))
afterEach(() => vi.unstubAllGlobals())

describe("whose games count", () => {
  it("a signed-in player's game on the full bank; never the demo, never an admin's", () => {
    expect(countingAccount("full", "u1", false)).toBe("u1")
    expect(countingAccount("demo", "u1", false)).toBeNull()
    expect(countingAccount("full", "u1", true)).toBeNull()
    expect(countingAccount("full", null, false)).toBeNull()
    // Until we know whether the account is an admin, nothing is counted.
    expect(countingAccount("full", "u1", undefined)).toBeNull()
  })
})

describe("the counters outbox", () => {
  it("adds up per card and sends one batch", async () => {
    statsOutbox.record("u1", [
      { cardId: "cardio-0001", field: "draws" },
      { cardId: "cardio-0001", field: "answers" },
      { cardId: "cardio-0001", field: "correct" },
      { cardId: "neuro-0002", field: "escapes" },
    ])
    const requests = fakeServer({ "POST /api/stats": () => ({ status: 200, body: { counted: 2 } }) })
    await expect(flushStats()).resolves.toBe(true)
    const body = (await requests[0]?.json()) as { batchId: string; cards: Array<{ cardId: string; draws: number; answers: number; correct: number; escapes: number }> }
    expect(body.cards).toEqual([
      { cardId: "cardio-0001", draws: 1, escapes: 0, answers: 1, correct: 1, steals: 0, stealsCorrect: 0 },
      { cardId: "neuro-0002", draws: 0, escapes: 1, answers: 0, correct: 0, steals: 0, stealsCorrect: 0 },
    ])
    expect(statsOutbox.get().pending).toBeNull()
    expect(statsOutbox.get().counts).toEqual({})
  })

  it("resends a batch with the same id after a lost answer, so the server counts it once", async () => {
    statsOutbox.record("u1", [{ cardId: "cardio-0001", field: "draws" }])
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))))
    await expect(flushStats()).resolves.toBe(false)
    const firstId = statsOutbox.get().pending?.batchId
    // Played on meanwhile: the new counts wait for the next batch.
    statsOutbox.record("u1", [{ cardId: "cardio-0001", field: "draws" }])

    const requests = fakeServer({ "POST /api/stats": () => ({ status: 200, body: { counted: 1 } }) })
    await expect(flushStats()).resolves.toBe(true)
    const ids = await Promise.all(requests.map(async (r) => ((await r.json()) as { batchId: string }).batchId))
    expect(ids[0]).toBe(firstId)
    expect(ids).toHaveLength(2)
    expect(ids[1]).not.toBe(firstId)
  })

  it("drops another account's counters rather than send them under this one", () => {
    statsOutbox.record("u1", [{ cardId: "cardio-0001", field: "draws" }])
    statsOutbox.claim("u2")
    expect(statsOutbox.get().counts).toEqual({})
  })
})
