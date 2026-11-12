import type { Locale } from "@vet-rounds/domain"
import { PACKS, WEAK } from "./languages.ts"
import { detect, flatten, similar, stem, tokenise } from "./text.ts"

/*
 * What an answer is made of: its terms, each weighed by how rare it is across
 * the bank, so "pimobendan" is most of a card and "dog" barely any of it.
 */

export interface Term {
  readonly key: string
  readonly w: string
  readonly num: number | null
  readonly stem: string
  weight: number
  /** Both ends of a range ("15-16 mm"): any value between them matches. */
  range?: readonly [number, number]
}

/** How many answers of the bank each term appears in. Build once per bank. */
export interface ScoreIndex {
  readonly df: ReadonlyMap<string, number>
  readonly docs: number
}

export const EMPTY_INDEX: ScoreIndex = { df: new Map(), docs: 0 }

/** Index a bank of answers (one entry per card, in the card's own language). */
export const makeIndex = (cards: Iterable<{ readonly question: string; readonly answer: string }>): ScoreIndex => {
  const df = new Map<string, number>()
  let docs = 0
  for (const card of cards) {
    const lang = detect(`${card.question} ${card.answer}`)
    const seen = new Set<string>()
    for (const t of tokenise(card.answer, lang)) {
      const key = stem(t.w, lang)
      if (seen.has(key)) continue
      seen.add(key)
      df.set(key, (df.get(key) ?? 0) + 1)
    }
    docs++
  }
  return { df, docs }
}

const MAX_IDF = 8
const idf = (key: string, index: ScoreIndex): number => {
  if (!index.docs) return 4 // un-indexed: every term weighs the same
  return Math.min(MAX_IDF, Math.log((index.docs + 1) / ((index.df.get(key) ?? 0) + 1)) + 1)
}

/** "one" and "un" are usually "the mitral one", "un chien": dropped when said alone. */
const AMBIGUOUS_ONE = new Set(["one", "un", "une", "uno", "una", "a"])

export interface TermOptions {
  readonly index: ScoreIndex
  /** The question asks for a figure: the figure is the answer, the prose around it is not. */
  readonly quantitative?: boolean
  /** Merge "15-16" into one fact (default true; off for what the player said). */
  readonly ranges?: boolean
}

export const termsOf = (text: string, lang: Locale, opts: TermOptions): Array<Term> => {
  const pack = PACKS[lang]
  const out: Array<Term> = []
  const seen = new Set<string>()

  for (const t of tokenise(text, lang)) {
    if (t.n != null && t.span === 1 && t.src !== undefined && AMBIGUOUS_ONE.has(t.src)) continue
    if (t.n == null) {
      if (t.w.length < 2) continue
      if (pack.stop.has(t.w) || pack.filler.has(t.w)) continue
    }
    const key = t.n != null ? `#${t.n}` : stem(t.w, lang)
    if (seen.has(key)) continue

    let weight = t.n != null ? idf(key, opts.index) * 1.35 : idf(key, opts.index)
    if (t.n == null && t.w.length <= 3) weight *= 0.7 // mm, iu, av: real but small
    if (t.n == null && WEAK.has(t.w)) weight *= 0.35
    if (opts.quantitative) weight *= t.n != null ? 2.6 : 0.45
    seen.add(key)
    out.push({ key, w: t.w, num: t.n, stem: t.n != null ? key : stem(t.w, lang), weight })
  }
  return opts.ranges === false ? out : collapseRanges(out, text)
}

/** "90 - 100 mmHg", "15–16 mm": one fact, answered by either end or anything between. */
const collapseRanges = (terms: Array<Term>, text: string): Array<Term> => {
  const s = flatten(text)
  const re = /(\d+(?:[.,]\d+)?)\s*(?:-|to|a|hasta|au?|and|et|y)\s*(\d+(?:[.,]\d+)?)/g
  const merged = new Set<Term>()
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    const lo = parseFloat((m[1] as string).replace(",", "."))
    const hi = parseFloat((m[2] as string).replace(",", "."))
    if (!(hi > lo) || hi / lo > 100) continue
    const a = terms.find((t) => t.num === lo)
    const b = terms.find((t) => t.num === hi)
    if (!a || !b) continue
    a.range = [lo, hi]
    merged.add(b)
  }
  return terms.filter((t) => !merged.has(t))
}

/* ---- initials ------------------------------------------------------------
   HCM and "hypertrophic cardiomyopathy" are the same answer. A word may give
   several letters, in order, as long as the first one starts the word
   (cardioMyopathy). Backtracks: ARVC must not let "arrhythmogenic" eat the R
   that belongs to "right". */

const looksLikeAcronym = (w: string): boolean => w.length >= 2 && w.length <= 6 && !/\d/.test(w)

const acronymSpan = (acr: string, words: ReadonlyArray<string>, start: number): number => {
  const go = (k: number, wi: number): number => {
    if (k === acr.length) return wi - start
    const w = words[wi]
    if (w === undefined || w[0] !== acr[k]) return 0
    let used = go(k + 1, wi + 1)
    if (used) return used
    let cursor = 1
    let kk = k + 1
    while (kk < acr.length) {
      const at = w.indexOf(acr[kk] as string, cursor)
      if (at < 0) break
      cursor = at + 1
      kk++
      used = go(kk, wi + 1)
      if (used) return used
    }
    return 0
  }
  return go(0, start)
}

const acronymHit = (acr: string, words: ReadonlyArray<string>): boolean => {
  if (!looksLikeAcronym(acr)) return false
  for (let i = 0; i < words.length; i++) if (acronymSpan(acr, words, i)) return true
  return false
}

/** The player said "HCM" and the card spells it out: add stand-in terms for the words it covers. */
export const expandAcronyms = (spoken: Array<Term>, reference: string, lang: Locale): Array<Term> => {
  const words = tokenise(reference, lang)
    .filter((t) => t.n == null && t.w.length > 1)
    .map((t) => t.w)
  if (!words.length) return spoken
  const extra: Array<Term> = []
  for (const s of spoken) {
    if (s.num != null || !looksLikeAcronym(s.w)) continue
    for (let i = 0; i < words.length; i++) {
      const used = acronymSpan(s.w, words, i)
      if (!used) continue
      for (let k = 0; k < used; k++) {
        const w = words[i + k] as string
        extra.push({ key: stem(w, lang), w, num: null, stem: stem(w, lang), weight: s.weight / used })
      }
      break
    }
  }
  return extra.length ? spoken.concat(extra) : spoken
}

const FUZZ = 0.84

/** How well one reference term was covered by what was said, 0..1. */
export const matchTerm = (term: Term, spoken: ReadonlyArray<Term>): number => {
  if (term.num != null) {
    for (const s of spoken) {
      if (s.num == null) continue
      if (term.range) {
        if (s.num >= term.range[0] - 1e-9 && s.num <= term.range[1] + 1e-9) return 1
      } else if (s.num === term.num) return 1
      else if (term.num !== 0 && Math.abs(s.num - term.num) / Math.abs(term.num) <= 0.02) return 0.9
    }
    return 0
  }
  let best = 0
  for (const s of spoken) {
    if (s.num != null) continue
    if (s.w === term.w || s.stem === term.stem) return 1
    best = Math.max(best, similar(s.w, term.w), similar(s.stem, term.stem))
  }
  if (best >= FUZZ) return best
  if (acronymHit(term.w, spoken.filter((s) => s.num == null).map((s) => s.w))) return 0.95
  return 0
}
