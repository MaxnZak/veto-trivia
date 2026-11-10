import { Schema } from "effect"
import { CardLocale, CardType, TranslationStatus, type Card, type Locale } from "./card.ts"
import { Difficulty, POINTS } from "./difficulty.ts"
import { Discipline } from "./discipline.ts"

/*
 * Writing cards in the admin space (SPEC §6.4). The rules live here, pure, so
 * the form and the server apply exactly the same ones: what makes a card
 * valid (ADM-22), how a new card gets its id (ADM-25), and when a translation
 * goes stale (BAN-11, BAN-13).
 */

export const BankName = Schema.Literals(["full", "demo"])
export type BankName = typeof BankName.Type

/** draft: never dealt; published: dealt; retired: no longer dealt, never deleted (SPEC ADM-25). */
export const CardStatus = Schema.Literals(["draft", "published", "retired"])
export type CardStatus = typeof CardStatus.Type

/** What an admin writes. The id and the points are not theirs to choose. */
export const CardDraft = Schema.Struct({
  bank: BankName,
  category: Discipline,
  difficulty: Difficulty,
  type: CardType,
  image: Schema.NullOr(Schema.String),
  locales: Schema.Struct({ en: CardLocale, fr: Schema.NullOr(CardLocale), es: Schema.NullOr(CardLocale) }),
  translationStatus: Schema.Struct({ fr: TranslationStatus, es: TranslationStatus }),
  flags: Schema.Array(Schema.String),
})
export type CardDraft = typeof CardDraft.Type

export const MAX_CHOICES = 5

/** The two options of a true-or-false card, in each language. */
export const TRUE_FALSE: Readonly<Record<Locale, readonly [string, string]>> = { en: ["True", "False"], fr: ["Vrai", "Faux"], es: ["Verdadero", "Falso"] }

export type CardIssueCode =
  | "promptRequired"
  | "answerRequired"
  | "verdictRequired"
  | "choicesCount"
  | "choiceEmpty"
  | "choicesDuplicate"
  | "correctRequired"
  | "choicesMismatch"
  | "correctMismatch"

/** One reason a card cannot be saved, in one language. */
export interface CardIssue {
  readonly lang: Locale
  readonly code: CardIssueCode
}

const LANGS = ["en", "fr", "es"] as const

/**
 * Everything wrong with a draft, empty when it can be saved (SPEC ADM-22).
 * English is complete; a translation present must say the same thing with the
 * same options and the same right answer (BAN-16).
 */
export const cardIssues = (draft: CardDraft): Array<CardIssue> => {
  const issues: Array<CardIssue> = []
  const en = draft.locales.en
  for (const lang of LANGS) {
    const l = draft.locales[lang]
    if (!l) continue
    const add = (code: CardIssueCode) => issues.push({ lang, code })
    if (!l.prompt.trim()) add("promptRequired")
    if (!l.answer.trim()) add("answerRequired")
    if (draft.type === "true_false" && (l.correctIndex !== 0 && l.correctIndex !== 1)) add("verdictRequired")
    if (draft.type === "mcq") {
      const choices = (l.choices ?? []).map((c) => c.trim())
      if (choices.length < 2 || choices.length > MAX_CHOICES) add("choicesCount")
      if (choices.some((c) => !c)) add("choiceEmpty")
      if (new Set(choices.filter(Boolean).map((c) => c.toLowerCase())).size !== choices.filter(Boolean).length) add("choicesDuplicate")
      if (l.correctIndex === null || l.correctIndex < 0 || l.correctIndex >= choices.length) add("correctRequired")
    }
    if (lang !== "en" && draft.type !== "open") {
      if ((l.choices?.length ?? 0) !== (en.choices?.length ?? 0) && draft.type === "mcq") add("choicesMismatch")
      if (l.correctIndex !== en.correctIndex) add("correctMismatch")
    }
  }
  return issues
}

/** The card a draft becomes: points from the colour, one type everywhere, true/false options written for each language. */
export const draftToCard = (id: string, draft: CardDraft): Card => {
  const shape = (lang: Locale, l: CardLocale): CardLocale => {
    const prompt = l.prompt.trim()
    return {
      ...l,
      type: draft.type,
      prompt,
      sourceText: l.sourceText.trim() || prompt,
      answer: l.answer.trim(),
      explanation: l.explanation?.trim() || null,
      accept: l.accept?.trim() || null,
      choices: draft.type === "open" ? null : draft.type === "true_false" ? [...TRUE_FALSE[lang]] : (l.choices ?? []).map((c) => c.trim()),
      correctIndex: draft.type === "open" ? null : l.correctIndex,
    }
  }
  return {
    id,
    category: draft.category,
    difficulty: draft.difficulty,
    points: POINTS[draft.difficulty],
    type: draft.type,
    image: draft.image?.trim() || null,
    locales: {
      en: shape("en", draft.locales.en),
      fr: draft.locales.fr && shape("fr", draft.locales.fr),
      es: draft.locales.es && shape("es", draft.locales.es),
    },
    translationStatus: {
      fr: draft.locales.fr ? draft.translationStatus.fr : "missing",
      es: draft.locales.es ? draft.translationStatus.es : "missing",
    },
    flags: draft.flags,
  }
}

/** The part of a locale that carries meaning: what the players see and are judged on. */
const meaning = (l: CardLocale | null) => (l ? JSON.stringify([l.type, l.prompt, l.answer, l.explanation, l.accept, l.choices, l.correctIndex]) : null)

/**
 * Whether an edit changed what players are asked and judged on, in English:
 * then the card's calibration starts again from zero (SPEC ADM-27). A new
 * colour, status or translation does not.
 */
export const englishMeaningChanged = (before: Card, after: Card): boolean => meaning(before.locales.en) !== meaning(after.locales.en)

/**
 * After an edit: a translation left untouched while the English changed no
 * longer says the same thing. It goes stale, so the card is served in English
 * until someone reviews it; a reviewed one is never overwritten (SPEC BAN-11, BAN-13).
 */
export const staleTranslations = (before: Card, after: Card): Card => {
  if (meaning(before.locales.en) === meaning(after.locales.en)) return after
  const status = { ...after.translationStatus }
  for (const lang of ["fr", "es"] as const) {
    const untouched = meaning(before.locales[lang]) === meaning(after.locales[lang])
    if (after.locales[lang] && untouched) status[lang] = "stale"
  }
  return { ...after, translationStatus: status }
}

/**
 * A new card's id: its discipline (or "sample" in the demo bank) and the next
 * number never used for that prefix. Retired cards keep theirs, so an id is
 * never reused (SPEC ADM-25, fix for B13).
 */
export const nextCardId = (prefix: string, existing: Iterable<string>): string => {
  let max = 0
  for (const id of existing) {
    const m = new RegExp(`^${prefix}-(\\d+)$`).exec(id)
    if (m?.[1]) max = Math.max(max, Number(m[1]))
  }
  return `${prefix}-${String(max + 1).padStart(4, "0")}`
}

export const idPrefix = (draft: Pick<CardDraft, "bank" | "category">): string => (draft.bank === "demo" ? "sample" : draft.category)
