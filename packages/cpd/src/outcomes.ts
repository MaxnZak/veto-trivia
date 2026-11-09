import { DIFFICULTIES, DISCIPLINES, type Difficulty, type Discipline, type Locale, type OutcomeRef } from "@vet-rounds/domain"
import { BANDS, PREAMBLE, STATEMENTS } from "./outcomes.generated.ts"

/** The 28 stated learning outcomes, one per discipline × colour (SPEC §7.5). */
export const OUTCOME_COUNT = DISCIPLINES.length * DIFFICULTIES.length

export const outcomeText = (discipline: Discipline, difficulty: Difficulty, lang: Locale): string => STATEMENTS[`${discipline}/${difficulty}`][lang]
export const bandVerb = (difficulty: Difficulty, lang: Locale): string => BANDS[difficulty][lang]
export const outcomesPreamble = (lang: Locale): string => PREAMBLE[lang]

/** Outcomes engaged by a set of cards, deduplicated, in game order: disciplines, then easy to very hard. */
export const outcomesCovered = (entries: Iterable<{ readonly discipline: Discipline; readonly difficulty: Difficulty }>): Array<OutcomeRef> => {
  const seen = new Set<string>()
  for (const e of entries) seen.add(`${e.discipline}/${e.difficulty}`)
  const out: Array<OutcomeRef> = []
  for (const discipline of DISCIPLINES) for (const difficulty of DIFFICULTIES) if (seen.has(`${discipline}/${difficulty}`)) out.push({ discipline, difficulty })
  return out
}
