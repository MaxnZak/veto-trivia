import { Schema } from "effect"
import { Difficulty } from "./difficulty.ts"
import { Discipline } from "./discipline.ts"

export const LOCALES = ["en", "fr", "es"] as const
export const Locale = Schema.Literals(LOCALES)
export type Locale = typeof Locale.Type

/** How a card is answered (SPEC §5.1). */
export const CardType = Schema.Literals(["open", "true_false", "mcq"])
export type CardType = typeof CardType.Type

export const TranslationStatus = Schema.Literals(["reviewed", "machine", "stale", "missing"])
export type TranslationStatus = typeof TranslationStatus.Type

/** One card's content in one language. */
export const CardLocale = Schema.Struct({
  type: CardType,
  /** The question as shown, with any inline options removed. */
  prompt: Schema.String,
  /** The question as originally written. */
  sourceText: Schema.String,
  answer: Schema.String,
  explanation: Schema.NullOr(Schema.String),
  /** Short forms accepted out loud, separated by "/". */
  accept: Schema.NullOr(Schema.String),
  choices: Schema.NullOr(Schema.Array(Schema.String)),
  correctIndex: Schema.NullOr(Schema.Int),
})
export type CardLocale = typeof CardLocale.Type

/** A card as stored in the bank (format of docs/spec/data/questions.json, SPEC §6.2). */
export const Card = Schema.Struct({
  id: Schema.String,
  category: Discipline,
  difficulty: Difficulty,
  points: Schema.Int,
  type: CardType,
  image: Schema.NullOr(Schema.String),
  locales: Schema.Struct({
    en: CardLocale,
    fr: Schema.NullOr(CardLocale),
    es: Schema.NullOr(CardLocale),
  }),
  translationStatus: Schema.Struct({ fr: TranslationStatus, es: TranslationStatus }),
  flags: Schema.Array(Schema.String),
})
export type Card = typeof Card.Type

/**
 * The part of a card the game engine needs. The engine never sees text:
 * it deals, scores and decides steals from these fields alone.
 */
export const CardRef = Schema.Struct({
  id: Schema.String,
  discipline: Discipline,
  difficulty: Difficulty,
  type: CardType,
  /** Number of options on a card answered by picking, null for an open card. */
  optionCount: Schema.NullOr(Schema.Int),
})
export type CardRef = typeof CardRef.Type

export const toCardRef = (card: Card): CardRef => ({
  id: card.id,
  discipline: card.category,
  difficulty: card.difficulty,
  type: card.type,
  optionCount: card.type === "true_false" ? 2 : (card.locales.en.choices?.length ?? null),
})

/** Read back cards saved by the web app (offline copy), or null if damaged or outdated. */
export const decodeCards = (input: unknown): ReadonlyArray<Card> | null => {
  const result = Schema.decodeUnknownOption(Schema.Array(Card))(input)
  return result._tag === "Some" ? result.value : null
}
