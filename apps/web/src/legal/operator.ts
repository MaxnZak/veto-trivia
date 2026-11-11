/*
 * Who runs The Vet Rounds, as the legal pages name them (docs/spec/RGPD.md,
 * decision R1). Fill these in before opening to real practices: every legal
 * page reads them from here, and a page with a value still in brackets is
 * not ready to publish.
 */
export const OPERATOR = {
  /** Legal name of the person or company running the service. */
  name: "[à compléter : nom légal de l’exploitant]",
  /** Postal address of the operator. */
  address: "[à compléter : adresse postale]",
  /** Where people write about their data and anything else. */
  email: "[à compléter : adresse de contact]",
  /** Person responsible for the publication (France, LCEN). */
  publisher: "[à compléter : directeur de la publication]",
} as const

/** The hosts, as French law asks the legal notice to name them. */
export const HOSTS = [
  { name: "Supabase Inc.", role: { en: "database and sign-in, EU region", fr: "base de données et connexion, région UE", es: "base de datos e inicio de sesión, región UE" }, site: "https://supabase.com", address: "[à compléter : adresse de Supabase Inc.]" },
  { name: "Railway Corp.", role: { en: "application server, EU region", fr: "serveur de l’application, région UE", es: "servidor de la aplicación, región UE" }, site: "https://railway.com", address: "[à compléter : adresse de Railway Corp.]" },
] as const

/** The date the texts were last changed, shown on each page. */
export const LEGAL_UPDATED = Date.UTC(2026, 10, 11)
