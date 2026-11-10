import { describe, expect, it } from "vitest"
import { calibrationOf, emptyTally } from "../src/index.ts"

const tally = (answers: number, correct: number) => ({ ...emptyTally(), answers, correct })

describe("ADM-17, ADM-18 calibration verdicts", () => {
  it("waits for enough answers before judging", () => {
    expect(calibrationOf(tally(19, 0), "green").verdict).toBe("tooFew")
    expect(calibrationOf(tally(0, 0), "green")).toMatchObject({ rate: null, gap: null, verdict: "tooFew" })
  })

  it("marks a card more than 20 points off its colour, with the direction", () => {
    // Green expects 85 %.
    expect(calibrationOf(tally(20, 12), "green")).toMatchObject({ rate: 0.6, gap: -25, verdict: "harder" })
    expect(calibrationOf(tally(20, 13), "green").verdict).toBe("asExpected")
    // Red expects 30 %.
    expect(calibrationOf(tally(20, 11), "red")).toMatchObject({ gap: 25, verdict: "easier" })
  })

  it("follows the thresholds an admin set", () => {
    expect(calibrationOf(tally(10, 7), "orange", { minAnswers: 10, gapPoints: 20 }).verdict).toBe("easier")
    expect(calibrationOf(tally(10, 7), "orange", { minAnswers: 10, gapPoints: 30 }).verdict).toBe("asExpected")
  })
})
