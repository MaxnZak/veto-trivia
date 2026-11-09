import type { AdminCard } from "@vet-rounds/api"
import { DIFFICULTIES, DISCIPLINES, type BankName, type CardStatus, type CardType, type Difficulty, type Discipline, type TranslationStatus } from "@vet-rounds/domain"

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
  readonly sort?: "id" | "updated"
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
    sort: oneOf(["id", "updated"] as const, search["sort"]),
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

export const applyFilters = (cards: ReadonlyArray<AdminCard>, f: CardFilters): Array<AdminCard> => {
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
    if (words.length) {
      const text = haystack(c)
      if (!words.every((w) => text.includes(w))) return false
    }
    return true
  })
  return f.sort === "updated" ? out.sort((a, b) => b.updatedAt - a.updatedAt) : out.sort((a, b) => a.card.id.localeCompare(b.card.id))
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
