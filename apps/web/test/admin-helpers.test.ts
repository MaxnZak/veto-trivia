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
