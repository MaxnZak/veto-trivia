import type { AdminCard } from "@vet-rounds/api"
import type { CardDraft, CardLocale, CardType, Locale } from "@vet-rounds/domain"

/* The card form's state and the small moves it makes. Pure, so they are tested on their own. */

export const emptyLocale = (type: CardType, choices = 3): CardLocale => ({
  type,
  prompt: "",
  sourceText: "",
  answer: "",
  explanation: null,
  accept: null,
  choices: type === "mcq" ? Array.from({ length: choices }, () => "") : type === "true_false" ? ["", ""] : null,
  correctIndex: null,
})

/** A blank card; "save and new" passes the bank, discipline, colour and type to keep (SPEC ADM-24). */
export const newDraft = (keep: Partial<Pick<CardDraft, "bank" | "category" | "difficulty" | "type">> = {}): CardDraft => {
  const type = keep.type ?? "open"
  return {
    bank: keep.bank ?? "full",
    category: keep.category ?? "cardio",
    difficulty: keep.difficulty ?? "green",
    type,
    image: null,
    locales: { en: emptyLocale(type), fr: null, es: null },
    translationStatus: { fr: "missing", es: "missing" },
    flags: [],
  }
}

export const draftOf = (c: AdminCard): CardDraft => ({
  bank: c.bank,
  category: c.card.category,
  difficulty: c.card.difficulty,
  type: c.card.type,
  image: c.card.image,
  locales: c.card.locales,
  translationStatus: c.card.translationStatus,
  flags: c.card.flags,
})

/** Change the type: options appear or go, everywhere at once. */
export const withType = (draft: CardDraft, type: CardType): CardDraft => {
  const reshape = (l: CardLocale | null): CardLocale | null => {
    if (!l) return null
    const choices = type === "mcq" ? (l.choices && l.choices.length >= 2 && l.type === "mcq" ? l.choices : ["", "", ""]) : type === "true_false" ? ["", ""] : null
    return { ...l, type, choices, correctIndex: type === "open" ? null : l.type === type ? l.correctIndex : null }
  }
  return { ...draft, type, locales: { en: reshape(draft.locales.en) ?? emptyLocale(type), fr: reshape(draft.locales.fr), es: reshape(draft.locales.es) } }
}

/**
 * Translations follow the English mechanics: same number of options, same
 * right answer (SPEC BAN-16). Applied before validating and saving.
 */
export const aligned = (draft: CardDraft): CardDraft => {
  const en = draft.locales.en
  const follow = (l: CardLocale | null): CardLocale | null => {
    if (!l) return null
    const choices = en.choices ? en.choices.map((_, i) => l.choices?.[i] ?? "") : null
    return { ...l, type: draft.type, choices, correctIndex: en.correctIndex }
  }
  return { ...draft, locales: { en, fr: follow(draft.locales.fr), es: follow(draft.locales.es) } }
}

/** Start a translation: empty texts, the English options' count. */
export const addTranslation = (draft: CardDraft, lang: Exclude<Locale, "en">): CardDraft =>
  aligned({
    ...draft,
    locales: { ...draft.locales, [lang]: emptyLocale(draft.type, draft.locales.en.choices?.length ?? 3) },
    translationStatus: { ...draft.translationStatus, [lang]: "reviewed" },
  })

export const removeTranslation = (draft: CardDraft, lang: Exclude<Locale, "en">): CardDraft => ({
  ...draft,
  locales: { ...draft.locales, [lang]: null },
  translationStatus: { ...draft.translationStatus, [lang]: "missing" },
})
