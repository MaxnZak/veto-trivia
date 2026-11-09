import { Schema } from "effect"
import { describe, expect, it } from "vitest"
import bank from "../../../docs/spec/data/questions.json" with { type: "json" }
import demo from "../../../docs/spec/data/questions-demo.json" with { type: "json" }
import config from "../../../docs/spec/data/game-config.json" with { type: "json" }
import {
  CHALLENGES,
  defaultTimeZone,
  Card,
  DEFAULT_RULES,
  HouseRules,
  POINTS,
  SOLO_TARGETS,
  estimatedMinutes,
  personKey,
  presetOf,
  toCardRef,
} from "../src/index.ts"

const decodeCards = Schema.decodeUnknownSync(Schema.Array(Card))

describe("card bank", () => {
  it("BAN-01 every card of the extracted bank matches the Card schema", () => {
    const cards = decodeCards(bank.questions)
    expect(cards).toHaveLength(1429)
    expect(decodeCards(demo.questions)).toHaveLength(56)
  })

  it("BAN-01 every card answered by picking carries its options and its right answer", () => {
    for (const card of decodeCards(bank.questions)) {
      const en = card.locales.en
      if (card.type === "open") continue
      expect(en.choices?.length, card.id).toBeGreaterThanOrEqual(2)
      expect(en.correctIndex, card.id).not.toBeNull()
    }
  })

  it("§6.1 counts 1016 open, 222 true/false and 191 multiple-choice cards", () => {
    const counts = { open: 0, true_false: 0, mcq: 0 }
    for (const card of decodeCards(bank.questions)) counts[card.type]++
    expect(counts).toEqual({ open: 1016, true_false: 222, mcq: 191 })
  })

  it("toCardRef gives a true/false two options", () => {
    const tf = decodeCards(bank.questions).find((c) => c.type === "true_false")
    expect(tf && toCardRef(tf).optionCount).toBe(2)
  })
})

describe("rules and challenges", () => {
  it("§4.1 a card is worth its colour", () => {
    expect(POINTS).toEqual({ green: 1, yellow: 2, orange: 3, red: 4 })
  })

  it("§4.3 the challenges match the extracted configuration, without One of Each (D2)", () => {
    const extracted = config.challenges.map((c) => ({ id: c.id, goals: c.goal.map((g) => [g.category, g.points]) }))
    expect(CHALLENGES.map((c) => ({ id: c.id, goals: c.goals.map((g) => [g.discipline, g.points]) }))).toEqual(extracted)
    expect(SOLO_TARGETS.map((t) => t.points)).toEqual([16, 24, 44])
  })

  it("SET-15 displays about 1.5 minutes per question", () => {
    expect(estimatedMinutes(21)).toBe(32)
  })

  it("SET-20/21 the default rules are the Standard preset; any change becomes Custom", () => {
    expect(presetOf(DEFAULT_RULES)).toBe("standard")
    expect(presetOf({ ...DEFAULT_RULES, escapes: 1, monkeys: 1, timerSeconds: 60 })).toBe("competitive")
    expect(presetOf({ ...DEFAULT_RULES, monkeys: 5 })).toBe("custom")
  })

  it("§3.3 rule bounds are enforced by the schema", () => {
    const decode = Schema.decodeUnknownSync(HouseRules)
    expect(() => decode({ ...DEFAULT_RULES, monkeys: 10 })).toThrow()
    expect(() => decode({ ...DEFAULT_RULES, streakLimit: 0 })).toThrow()
    expect(() => decode({ ...DEFAULT_RULES, timerSeconds: 45 })).toThrow()
  })
})

describe("practices", () => {
  it("CPD-57 a practice's default time zone follows its country, UTC otherwise", () => {
    expect([defaultTimeZone("FR"), defaultTimeZone("gb"), defaultTimeZone("ES"), defaultTimeZone("JP")]).toEqual(["Europe/Paris", "Europe/London", "Europe/Madrid", "UTC"])
  })
})

describe("people", () => {
  it("CPD-55 matches names ignoring case, accents and spacing", () => {
    expect(personKey(" Anne-Marie ")).toBe(personKey("anne-marie"))
    expect(personKey("Hélène  Dupont")).toBe("helene dupont")
    expect(personKey("A. Patel")).not.toBe(personKey("Anita Patel"))
  })
})
