import type { Card, CardLocale, Locale } from "@vet-rounds/domain"

/**
 * The card as shown in the interface language. A translation that is stale,
 * missing, or whose answering mechanics differ from English falls back to
 * English (SPEC BAN-11, BAN-16): the engine dealt the English mechanics.
 */
export const localeOf = (card: Card, locale: Locale): CardLocale => {
  if (locale === "en") return card.locales.en
  const translated = card.locales[locale]
  const status = card.translationStatus[locale]
  if (!translated || status === "stale" || status === "missing") return card.locales.en
  if (translated.type !== card.locales.en.type || translated.correctIndex !== card.locales.en.correctIndex) return card.locales.en
  return translated
}
