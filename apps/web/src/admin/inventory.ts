import type { AdminCard } from "@vet-rounds/api"
import { DIFFICULTIES, DISCIPLINES, type BankName, type CardType, type Difficulty, type Discipline } from "@vet-rounds/domain"

/*
 * The inventory of the bank (SPEC ADM-10, ADM-11, ADM-14), computed from the
 * admin card list so its figures always match what the list shows.
 */

/**
 * Below this many published cards a pile is weak: a few games can empty it
 * and the engine starts dealing a neighbouring colour (SPEC JEU-72).
 */
export const WEAK_PILE: Readonly<Record<BankName, number>> = { full: 10, demo: 1 }

export interface Pile {
  readonly discipline: Discipline
  readonly difficulty: Difficulty
  /** Published cards: the ones actually dealt. */
  readonly published: number
  readonly level: "empty" | "weak" | "ok"
}

/** Discipline × colour, published cards only. */
export const piles = (cards: ReadonlyArray<AdminCard>, bank: BankName): Array<Pile> =>
  DISCIPLINES.flatMap((discipline) =>
    DIFFICULTIES.map((difficulty) => {
      const published = cards.filter((c) => c.bank === bank && c.status === "published" && c.card.category === discipline && c.card.difficulty === difficulty).length
      return { discipline, difficulty, published, level: published === 0 ? "empty" : published < WEAK_PILE[bank] ? "weak" : "ok" } as const
    }),
  )

export interface Counters {
  readonly total: number
  readonly published: number
  readonly drafts: number
  readonly retired: number
  /** Published cards by type. */
  readonly byType: Readonly<Record<CardType, number>>
  /** Cards with at least one translation in that state. */
  readonly stale: number
  readonly machine: number
  readonly missing: number
  /** Cards with a point still to deal with (SPEC ADM-13). */
  readonly flagged: number
}

export const counters = (cards: ReadonlyArray<AdminCard>, bank: BankName): Counters => {
  const mine = cards.filter((c) => c.bank === bank)
  const published = mine.filter((c) => c.status === "published")
  const anyTranslation = (state: string) => mine.filter((c) => c.card.translationStatus.fr === state || c.card.translationStatus.es === state).length
  return {
    total: mine.length,
    published: published.length,
    drafts: mine.filter((c) => c.status === "draft").length,
    retired: mine.filter((c) => c.status === "retired").length,
    byType: {
      open: published.filter((c) => c.card.type === "open").length,
      true_false: published.filter((c) => c.card.type === "true_false").length,
      mcq: published.filter((c) => c.card.type === "mcq").length,
    },
    stale: anyTranslation("stale"),
    machine: anyTranslation("machine"),
    missing: anyTranslation("missing"),
    flagged: mine.filter((c) => c.card.flags.length > 0).length,
  }
}

const CSV_HEAD = [
  "id", "bank", "status", "version", "discipline", "difficulty", "points", "type", "image",
  "prompt_en", "answer_en", "explanation_en", "accept_en", "choices_en", "correct_index",
  "fr_status", "prompt_fr", "answer_fr", "es_status", "prompt_es", "answer_es",
  "flags", "updated_at", "updated_by",
] as const

const cell = (v: string | number | null): string => {
  const s = v === null ? "" : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * One row per card, every bank and status, for review in a spreadsheet and as
 * a backup (SPEC ADM-14). UTF-8 with a byte order mark so Excel reads accents;
 * options are joined with " | ".
 */
export const inventoryCsv = (cards: ReadonlyArray<AdminCard>): string => {
  const rows = [...cards]
    .sort((a, b) => a.card.id.localeCompare(b.card.id))
    .map((c) => {
      const { en, fr, es } = c.card.locales
      return [
        c.card.id, c.bank, c.status, c.version, c.card.category, c.card.difficulty, c.card.points, c.card.type, c.card.image,
        en.prompt, en.answer, en.explanation, en.accept, en.choices?.join(" | ") ?? null, en.correctIndex,
        c.card.translationStatus.fr, fr?.prompt ?? null, fr?.answer ?? null, c.card.translationStatus.es, es?.prompt ?? null, es?.answer ?? null,
        c.card.flags.join(" "), new Date(c.updatedAt).toISOString(), c.updatedBy,
      ]
    })
  return `\uFEFF${[CSV_HEAD, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`
}
