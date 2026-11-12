// @vitest-environment node
import type { AdminCard } from "@vet-rounds/api"
import { describe, expect, it } from "vitest"
import { aligned, newDraft, withType } from "@/admin/draft"
import { applyFilters, nearDuplicates, parseFilters } from "@/admin/filters"
import { makeCards } from "./fixtures"

/* The admin list's search and filters (SPEC ADM-12, ADM-23) and the form's moves. */

const bank: Array<AdminCard> = makeCards("open").map((card, i) => ({
  card: i === 0 ? { ...card, locales: { ...card.locales, fr: { ...card.locales.en, prompt: "Quel examen confirme l’hyperadrénocorticisme ?" } }, flags: ["barree_dans_notion"] } : card,
  bank: "full",
  status: i === 1 ? "draft" : "published",
  version: 1,
  statsVersion: 1,
  updatedAt: i,
  updatedBy: null,
}))

describe("ADM-12 search and filters", () => {
  it("finds words in any language, without caring for accents or case, and finds ids", () => {
    expect(applyFilters(bank, { q: "HYPERADRENO" }).map((c) => c.card.id)).toEqual([bank[0]?.card.id])
    expect(applyFilters(bank, { q: "neuro-red-2" }).map((c) => c.card.id)).toEqual(["neuro-red-2"])
  })

  it("combines filters", () => {
    expect(applyFilters(bank, { discipline: "endo", difficulty: "red" })).toHaveLength(2)
    expect(applyFilters(bank, { status: "draft" })).toHaveLength(1)
    expect(applyFilters(bank, { flagged: true })).toHaveLength(1)
    expect(applyFilters(bank, { sort: "updated" })[0]?.updatedAt).toBe(bank.length - 1)
  })

  it("reads filters from the URL and drops anything unknown", () => {
    expect(parseFilters({ discipline: "cardio", status: "nonsense", page: "3", flagged: "true", q: "" })).toEqual({ discipline: "cardio", page: 3, flagged: true })
  })
})

describe("ADM-23 near duplicates", () => {
  it("warns about a card whose prompt shares most words, never about itself", () => {
    const prompt = bank[5]?.card.locales.en.prompt ?? ""
    const near = nearDuplicates(prompt, bank, null)
    expect(near.map((n) => n.card.card.id)).toContain(bank[5]?.card.id)
    expect(nearDuplicates(prompt, bank, bank[5]?.card.id ?? null).every((n) => n.card.card.id !== bank[5]?.card.id)).toBe(true)
    expect(nearDuplicates("Hi", bank, null)).toEqual([])
  })
})

describe("the card form's moves", () => {
  it("BAN-16 translations follow the English options and right answer", () => {
    const d = withType(newDraft(), "mcq")
    const draft = {
      ...d,
      locales: {
        en: { ...d.locales.en, choices: ["A", "B", "C", "D"], correctIndex: 3 },
        fr: { ...d.locales.en, choices: ["a", "b"], correctIndex: 0 },
        es: null,
      },
    }
    const out = aligned(draft)
    expect(out.locales.fr?.choices).toEqual(["a", "b", "", ""])
    expect(out.locales.fr?.correctIndex).toBe(3)
  })

  it("switching to true-or-false gives two options and forgets the old right answer", () => {
    const mcq = withType(newDraft(), "mcq")
    const tf = withType({ ...mcq, locales: { ...mcq.locales, en: { ...mcq.locales.en, correctIndex: 2 } } }, "true_false")
    expect(tf.locales.en.choices).toHaveLength(2)
    expect(tf.locales.en.correctIndex).toBeNull()
    expect(withType(tf, "open").locales.en.choices).toBeNull()
  })
})

describe("ADM-10, ADM-11, ADM-14 the inventory", () => {
  it("counts the published cards of each pile and marks the weak and empty ones", async () => {
    const { piles } = await import("@/admin/inventory")
    // The fixture has 2 cards per pile, one of cardio/green is a draft.
    const grid = piles(bank, "full")
    expect(grid).toHaveLength(28)
    const cell = (d: string, c: string) => grid.find((p) => p.discipline === d && p.difficulty === c)
    expect(cell("cardio", "green")).toMatchObject({ published: 1, level: "weak" })
    expect(cell("neuro", "red")).toMatchObject({ published: 2, level: "weak" })
    expect(piles(bank, "demo").every((p) => p.level === "empty")).toBe(true)
  })

  it("counts statuses, types, translations and points to deal with", async () => {
    const { counters } = await import("@/admin/inventory")
    expect(counters(bank, "full")).toMatchObject({ total: 56, published: 55, drafts: 1, retired: 0, flagged: 1, missing: 56, byType: { open: 55, true_false: 0, mcq: 0 } })
  })

  it("exports one CSV row per card, with quotes where needed and a mark Excel reads as UTF-8", async () => {
    const { inventoryCsv } = await import("@/admin/inventory")
    const first = bank[0]
    if (!first) throw new Error("fixture")
    const csv = inventoryCsv([{ ...first, card: { ...first.card, locales: { ...first.card.locales, en: { ...first.card.locales.en, answer: 'Low-dose "dex", then ACTH' } } } }])
    expect(csv.startsWith("﻿id,bank,status")).toBe(true)
    const [, row] = csv.trim().split("\r\n")
    expect(row).toContain('"Low-dose ""dex"", then ACTH"')
    expect(row?.startsWith(`${first.card.id},full,published,1,cardio,green,1,open`)).toBe(true)
  })
})

describe("ADM-18, ADM-19 calibration in the admin", () => {
  const tallies = new Map([
    [bank[2]?.card.id ?? "", { draws: 30, escapes: 5, answers: 25, correct: 10, steals: 0, stealsCorrect: 0 }],
    [bank[3]?.card.id ?? "", { draws: 30, escapes: 0, answers: 25, correct: 24, steals: 0, stealsCorrect: 0 }],
  ])
  const view = { tallies, thresholds: { minAnswers: 20, gapPoints: 20 } }

  it("filters the cards off their colour and sorts by gap, rate, draws or escapes", () => {
    // Both are cardio/yellow (expected 65 %): 40 % is harder, 96 % is easier.
    expect(applyFilters(bank, { calibration: "harder" }, view).map((c) => c.card.id)).toEqual([bank[2]?.card.id])
    expect(applyFilters(bank, { calibration: "off" }, view)).toHaveLength(2)
    expect(applyFilters(bank, { sort: "gap" }, view).slice(0, 2).map((c) => c.card.id)).toEqual([bank[3]?.card.id, bank[2]?.card.id])
    expect(applyFilters(bank, { sort: "rate" }, view)[0]?.card.id).toBe(bank[2]?.card.id)
    expect(applyFilters(bank, { sort: "escapes" }, view)[0]?.card.id).toBe(bank[2]?.card.id)
  })

  it("reads only the totals of each card's current wording, and pools each colour", async () => {
    const { currentTallies, colourRates } = await import("@/admin/calibration")
    const id = bank[2]?.card.id ?? ""
    const current = currentTallies(bank, [
      { cardId: id, statsVersion: 1, draws: 1, escapes: 0, answers: 4, correct: 1, steals: 0, stealsCorrect: 0 },
      { cardId: id, statsVersion: 0, draws: 9, escapes: 0, answers: 9, correct: 9, steals: 0, stealsCorrect: 0 },
    ])
    expect(current.get(id)?.answers).toBe(4)
    const yellow = colourRates(bank, tallies, view.thresholds).find((r) => r.difficulty === "yellow")
    expect(yellow).toMatchObject({ answers: 50, rate: 34 / 50, expected: 0.65, easier: 1, harder: 1 })
  })
})
