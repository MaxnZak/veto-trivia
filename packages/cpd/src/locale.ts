import type { Locale } from "@vet-rounds/domain"

/** Dates are written day before month in all three languages (SPEC CPD-34). Apart from the messages, so loading it costs nothing (`@vet-rounds/cpd/locale`). */
export const DATE_LOCALE: Readonly<Record<Locale, string>> = { en: "en-GB", fr: "fr-FR", es: "es-ES" }
