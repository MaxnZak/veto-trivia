import type { AdminCard } from "@vet-rounds/api"
import { calibrationOf, DIFFICULTIES, DISCIPLINES, emptyTally, type BankName, type CalibrationThresholds, type CardTally, type CardStatus, type CardType, type Difficulty, type Discipline, type TranslationStatus } from "@vet-rounds/domain"

/*
 * The card list's search and filters (SPEC ADM-12). They live in the URL, so
 * a filtered list survives a reload and "back" after editing a card.
 */

export interface CardFilters {
  readonly q?: string
  readonly bank?: BankName
  readonly discipline?: Discipline
  readonly difficulty?: Difficulty
  readonly type?: CardType
  readonly status?: CardStatus
  readonly image?: "with" | "without"
  /** Cards with at least one translation in this state. */
  readonly translation?: TranslationStatus
  /** Cards with a point still to deal with (SPEC ADM-13). */
  readonly flagged?: boolean
  /** Cards whose real pass rate is off their colour (SPEC ADM-18). */
  readonly calibration?: "easier" | "harder" | "off"
  readonly sort?: "id" | "updated" | "rate" | "gap" | "draws" | "escapes"
  readonly page?: number
}

export const PAGE_SIZE = 50

const oneOf = <T extends string>(values: ReadonlyArray<T>, v: unknown): T | undefined => (typeof v === "string" && (values as ReadonlyArray<string>).includes(v) ? (v as T) : undefined)

/** Read the filters from the URL, dropping anything unknown. */
export const parseFilters = (search: Record<string, unknown>): CardFilters => {
  const page = Number(search["page"])
  const entries = {
    q: typeof search["q"] === "string" && search["q"] ? search["q"] : undefined,
    bank: oneOf(["full", "demo"] as const, search["bank"]),
    discipline: oneOf(DISCIPLINES, search["discipline"]),
    difficulty: oneOf(DIFFICULTIES, search["difficulty"]),
    type: oneOf(["open", "true_false", "mcq"] as const, search["type"]),
    status: oneOf(["draft", "published", "retired"] as const, search["status"]),
    image: oneOf(["with", "without"] as const, search["image"]),
    translation: oneOf(["reviewed", "machine", "stale", "missing"] as const, search["translation"]),
    flagged: search["flagged"] === true || search["flagged"] === "true" ? true : undefined,
    calibration: oneOf(["easier", "harder", "off"] as const, search["calibration"]),
    sort: oneOf(["id", "updated", "rate", "gap", "draws", "escapes"] as const, search["sort"]),
    page: Number.isInteger(page) && page > 1 ? page : undefined,
  }
  return Object.fromEntries(Object.entries(entries).filter(([, v]) => v !== undefined)) as CardFilters
}

/** Lower case, without accents: "Hyperadrénocorticisme" is found by "hyperadreno". */
export const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()

/** Everything searchable on a card: its id and its text in all three languages. */
const haystack = (c: AdminCard): string =>
  fold(
    [c.card.id, ...(["en", "fr", "es"] as const).flatMap((l) => {
      const loc = c.card.locales[l]
      return loc ? [loc.prompt, loc.answer, loc.explanation ?? "", loc.accept ?? "", ...(loc.choices ?? [])] : []
    })].join("\n"),
  )

/** What calibration filters and sorts read: each card's current totals, and the thresholds in use. */
export interface CalibrationView {
  readonly tallies: ReadonlyMap<string, CardTally>
  readonly thresholds: CalibrationThresholds
}

export const applyFilters = (cards: ReadonlyArray<AdminCard>, f: CardFilters, calibration?: CalibrationView): Array<AdminCard> => {
  const tally = (c: AdminCard) => calibration?.tallies.get(c.card.id) ?? emptyTally()
  const judged = (c: AdminCard) => calibrationOf(tally(c), c.card.difficulty, calibration?.thresholds)
  const words = f.q ? fold(f.q).split(/\s+/).filter(Boolean) : []
  const out = cards.filter((c) => {
    const card = c.card
    if (f.bank && c.bank !== f.bank) return false
    if (f.discipline && card.category !== f.discipline) return false
    if (f.difficulty && card.difficulty !== f.difficulty) return false
    if (f.type && card.type !== f.type) return false
    if (f.status && c.status !== f.status) return false
    if (f.image === "with" && !card.image) return false
    if (f.image === "without" && card.image) return false
    if (f.translation && card.translationStatus.fr !== f.translation && card.translationStatus.es !== f.translation) return false
    if (f.flagged && card.flags.length === 0) return false
    if (f.calibration) {
      const verdict = judged(c).verdict
      if (f.calibration === "off" ? verdict !== "easier" && verdict !== "harder" : verdict !== f.calibration) return false
    }
    if (words.length) {
      const text = haystack(c)
      if (!words.every((w) => text.includes(w))) return false
    }
    return true
  })
  const absGap = (c: AdminCard) => {
    const g = judged(c).gap
    return g === null ? null : Math.abs(g)
  }
  // Cards without answers go last in rate and gap order: there is nothing to compare yet.
  const last = (n: number | null, dir: 1 | -1) => (n === null ? Number.POSITIVE_INFINITY : dir * n)
  const by: Record<NonNullable<CardFilters["sort"]>, (a: AdminCard, b: AdminCard) => number> = {
    id: (a, b) => a.card.id.localeCompare(b.card.id),
    updated: (a, b) => b.updatedAt - a.updatedAt,
    rate: (a, b) => last(judged(a).rate, 1) - last(judged(b).rate, 1),
    // Furthest from the colour first, whichever the direction.
    gap: (a, b) => last(absGap(a), -1) - last(absGap(b), -1),
    draws: (a, b) => tally(b).draws - tally(a).draws,
    escapes: (a, b) => tally(b).escapes - tally(a).escapes,
  }
  return out.sort((a, b) => by[f.sort ?? "id"](a, b) || a.card.id.localeCompare(b.card.id))
}

const wordsOf = (text: string) => new Set(fold(text).split(/[^a-z0-9]+/).filter((w) => w.length > 2))

/**
 * Cards whose English prompt shares most of its words with this one: a
 * warning while typing, never a block (SPEC ADM-23).
 */
export const nearDuplicates = (prompt: string, cards: ReadonlyArray<AdminCard>, exceptId: string | null, limit = 3): Array<{ card: AdminCard; similarity: number }> => {
  const mine = wordsOf(prompt)
  if (mine.size < 3) return []
  return cards
    .filter((c) => c.card.id !== exceptId)
    .map((card) => {
      const theirs = wordsOf(card.card.locales.en.prompt)
      let shared = 0
      for (const w of mine) if (theirs.has(w)) shared++
      return { card, similarity: shared / (mine.size + theirs.size - shared || 1) }
    })
    .filter((x) => x.similarity >= 0.5)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit)
}
