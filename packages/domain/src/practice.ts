/**
 * Default time zone for a practice's country (ISO 3166-1 alpha-2). The practice
 * can change it; dates and times on exports are written in this zone so they
 * read the same on every device (SPEC CPD-57).
 */
const BY_COUNTRY: Readonly<Record<string, string>> = {
  GB: "Europe/London",
  IE: "Europe/Dublin",
  FR: "Europe/Paris",
  BE: "Europe/Brussels",
  CH: "Europe/Zurich",
  LU: "Europe/Luxembourg",
  ES: "Europe/Madrid",
  PT: "Europe/Lisbon",
  DE: "Europe/Berlin",
  IT: "Europe/Rome",
  NL: "Europe/Amsterdam",
}

export const defaultTimeZone = (country: string): string => BY_COUNTRY[country.toUpperCase()] ?? "UTC"
