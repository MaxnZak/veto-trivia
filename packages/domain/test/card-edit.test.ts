import { describe, expect, it } from "vitest"
import { cardIssues, draftToCard, nextCardId, staleTranslations, type CardDraft, type CardLocale } from "../src/index.ts"

const locale = (over: Partial<CardLocale> = {}): CardLocale => ({
  type: "open",
  prompt: "What is the drug of choice?",
  sourceText: "",
  answer: "Furosemide.",
  explanation: null,
  accept: null,
  choices: null,
  correctIndex: null,
  ...over,
})

const draft = (over: Partial<CardDraft> = {}): CardDraft => ({
  bank: "full",
  category: "cardio",
  difficulty: "orange",
  type: "open",
  image: null,
  locales: { en: locale(), fr: null, es: null },
  translationStatus: { fr: "missing", es: "missing" },
  flags: [],
  ...over,
})

const mcq = (choices: Array<string>, correctIndex: number | null) => locale({ type: "mcq", choices, correctIndex })

describe("ADM-22 what makes a card valid", () => {
  it("accepts a complete open card", () => expect(cardIssues(draft())).toEqual([]))

  it("needs a prompt and an answer", () => {
    expect(cardIssues(draft({ locales: { en: locale({ prompt: " ", answer: "" }), fr: null, es: null } }))).toEqual([
      { lang: "en", code: "promptRequired" },
      { lang: "en", code: "answerRequired" },
    ])
  })

  it("needs 2 to 5 distinct options and the right one for a multiple choice", () => {
    const codes = (choices: Array<string>, correct: number | null) => cardIssues(draft({ type: "mcq", locales: { en: mcq(choices, correct), fr: null, es: null } })).map((i) => i.code)
    expect(codes(["A", "B", "C"], 2)).toEqual([])
    expect(codes(["A"], 0)).toEqual(["choicesCount"])
    expect(codes(["A", "B", "C", "D", "E", "F"], 0)).toEqual(["choicesCount"])
    expect(codes(["A", "a", "B"], 0)).toEqual(["choicesDuplicate"])
    expect(codes(["A", "", "B"], 0)).toEqual(["choiceEmpty"])
    expect(codes(["A", "B"], null)).toEqual(["correctRequired"])
  })

  it("needs the verdict of a true-or-false", () => {
    expect(cardIssues(draft({ type: "true_false", locales: { en: locale({ type: "true_false" }), fr: null, es: null } })).map((i) => i.code)).toEqual(["verdictRequired"])
  })

  it("BAN-16 a translation keeps the same options and the same right answer", () => {
    const issues = cardIssues(draft({ type: "mcq", locales: { en: mcq(["A", "B", "C"], 2), fr: mcq(["A", "B"], 1), es: null } }))
    expect(issues).toEqual([
      { lang: "fr", code: "choicesMismatch" },
      { lang: "fr", code: "correctMismatch" },
    ])
  })
})

describe("draftToCard", () => {
  it("takes the points from the colour and writes the true/false options in each language", () => {
    const tf = locale({ type: "open", correctIndex: 1 })
    const card = draftToCard("cardio-0201", draft({ type: "true_false", locales: { en: tf, fr: { ...tf, prompt: "Vrai ou faux ?" }, es: null }, translationStatus: { fr: "reviewed", es: "machine" } }))
    expect(card.points).toBe(3)
    expect(card.locales.en.choices).toEqual(["True", "False"])
    expect(card.locales.fr?.choices).toEqual(["Vrai", "Faux"])
    expect(card.locales.en.sourceText).toBe("What is the drug of choice?")
    expect(card.translationStatus).toEqual({ fr: "reviewed", es: "missing" })
  })
})

describe("BAN-11, BAN-13 translations after an English edit", () => {
  const before = draftToCard("cardio-0001", draft({ locales: { en: locale(), fr: locale({ prompt: "Quel est le traitement ?" }), es: locale({ prompt: "¿Cuál?" }) }, translationStatus: { fr: "reviewed", es: "machine" } }))

  it("an untouched translation goes stale; one edited in the same save keeps its status", () => {
    const after = { ...before, locales: { ...before.locales, en: { ...before.locales.en, answer: "Furosemide, then pimobendan." }, es: before.locales.es && { ...before.locales.es, answer: "Furosemida, luego pimobendán." } } }
    expect(staleTranslations(before, after).translationStatus).toEqual({ fr: "stale", es: "machine" })
  })

  it("a change of colour alone touches no translation", () => {
    expect(staleTranslations(before, { ...before, difficulty: "red", points: 4 }).translationStatus).toEqual({ fr: "reviewed", es: "machine" })
  })
})

describe("ADM-25 ids", () => {
  it("are never reused: the next number after every id ever given, retired ones included", () => {
    expect(nextCardId("cardio", ["cardio-0001", "cardio-0200", "neuro-0300", "cardio-0007"])).toBe("cardio-0201")
    expect(nextCardId("sample", [])).toBe("sample-0001")
  })
})
