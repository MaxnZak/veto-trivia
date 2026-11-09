import type { Locale } from "@vet-rounds/domain"
import { GENERATED } from "./messages.generated.ts"

/** Texts written for the rebuild, not present in the old app. */
const ADDED = {
  // SPEC CPD §7.6 (fix for B21): a one-player session has no colleagues to count.
  "session.solo": {
    en: "I took part in a structured clinical knowledge session ({session}) lasting {mins} minutes, on my own, covering {disciplines}. I was asked {faced} questions and answered {correct} of them correctly.",
    fr: "J’ai participé à une séance structurée de connaissances cliniques ({session}) de {mins} minutes, en solo, portant sur {disciplines}. {faced} questions m’ont été posées et j’ai répondu correctement à {correct} d’entre elles.",
    es: "Participé en una sesión estructurada de conocimientos clínicos ({session}) de {mins} minutos, en solitario, sobre {disciplines}. Me hicieron {faced} preguntas y respondí correctamente a {correct} de ellas.",
  },
} as const

const MESSAGES = { ...GENERATED, ...ADDED }
export type MessageKey = keyof typeof MESSAGES

/** One message in one language, with {placeholders} filled in. */
export const t = (lang: Locale, key: MessageKey, vars: Readonly<Record<string, string | number>> = {}): string => {
  let out: string = MESSAGES[key][lang]
  for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v))
  return out
}

/** Dates are written day before month in all three languages (SPEC CPD-34). */
export const DATE_LOCALE: Readonly<Record<Locale, string>> = { en: "en-GB", fr: "fr-FR", es: "es-ES" }

export const formatDay = (at: number, lang: Locale): string =>
  new Date(at).toLocaleDateString(DATE_LOCALE[lang], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
