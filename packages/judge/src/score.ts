import { SPOKEN_PASS_BAR, type Difficulty, type Locale } from "@vet-rounds/domain"
import { PACKS } from "./languages.ts"
import { expandAcronyms, matchTerm, termsOf, type ScoreIndex, type Term } from "./terms.ts"
import { detect, flatten } from "./text.ts"
import { bareVerdict, matchTrueFalse } from "./verdict.ts"

/** The text of a card the scorer reads, in one language. */
export interface JudgedText {
  readonly question: string
  readonly answer: string
  /** Short forms accepted out loud, separated by "/": scored instead of the answer when present. */
  readonly accept: string | null
}

export interface ScoreResult {
  readonly score: number
  readonly need: number
  readonly pass: boolean
  /** Within reach of the bar: "on the right track, but not precise enough" (SPEC REP-23). */
  readonly near: boolean
  readonly heard: string
  readonly matched: ReadonlyArray<string>
  readonly missed: ReadonlyArray<string>
  readonly lang: Locale
}

/* Constants of SPEC §5.5. tools: test/bank.test.ts measures them on the whole bank. */
const ASKS_A_FIGURE = [
  /\bhow (?:much|many|long|often|fast|old|high|low|big|wide|deep)\b/,
  /\bat what\b/,
  /\bby what\b/,
  /\bwithin what\b/,
  /\bcombien\b/,
  /\ba partir de qu/,
  /\bau bout de\b/,
  /\bdans quel delai\b/,
  /\bcuant[oa]s?\b/,
  /\ben cuanto\b/,
]
const MEASURED = new RegExp(
  "\\b(?:" +
    "value|limit|range|ratio|dose|dosage|rate|diameter|pressure|concentration|level|threshold" +
    "|percentage|number|volume|weight|temperature|duration|age|size|count|interval|half.life|dosing" +
    "|valeur|limite|posologie|taux|diametre|pression|seuil|pourcentage|nombre|poids|temperature" +
    "|duree|taille|intervalle|rapport|delai|frequence|demi.vie" +
    "|valor|dosis|tasa|presion|umbral|porcentaje|numero|peso|temperatura|duracion|edad|tamano" +
    "|intervalo|relacion|frecuencia" +
    ")\\b",
)
/** Repeating the question back is not knowing the answer. */
const CONTEXT_DISCOUNT = 0.06
/** Extra words are free up to half the answer's weight, then cost up to 30%. */
const NOISE_FREE = 0.5
const NOISE_COST = 0.3
/** "Near" is anything at or above 55% of the bar. */
export const NEAR_RATIO = 0.55

const weigh = (terms: ReadonlyArray<Term>): number => terms.reduce((s, t) => s + t.weight, 0)

const isQuantitative = (question: string, reference: ReadonlyArray<Term>): boolean => {
  if (!reference.some((t) => t.num != null)) return false
  const s = flatten(question)
  return ASKS_A_FIGURE.some((re) => re.test(s)) || MEASURED.test(s)
}

const scoreAgainst = (ref: ReadonlyArray<Term>, spoken: ReadonlyArray<Term>) => {
  const total = weigh(ref)
  if (!total) return { score: 0, matched: [] as Array<Term>, missed: [] as Array<Term> }
  let got = 0
  const matched: Array<Term> = []
  const missed: Array<Term> = []
  for (const t of ref) {
    const m = matchTerm(t, spoken)
    got += t.weight * m
    ;(m >= 0.5 ? matched : missed).push(t)
  }
  let noise = 0
  for (const s of spoken) if (!ref.some((t) => matchTerm(t, [s]) >= 0.5)) noise += s.weight
  const excess = Math.max(0, noise / total - NOISE_FREE)
  const penalty = 1 - NOISE_COST * Math.min(1, excess)
  return { score: Math.max(0, Math.min(1, (got / total) * penalty)), matched, missed }
}

type TargetKind = "whole" | "lead" | "sentence" | "alternative"

/** The pieces of an answer a player may legitimately give: all of it, a sentence, or one item of a list. */
const targets = (reference: string): Array<{ text: string; kind: TargetKind }> => {
  const out: Array<{ text: string; kind: TargetKind }> = [{ text: reference, kind: "whole" }]
  const sentences = reference
    .split(/(?<=[.!?])\s+|\s*\n+\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2)
  if (sentences.length > 1) sentences.forEach((s, i) => out.push({ text: s, kind: i === 0 ? "lead" : "sentence" }))

  const parts = reference
    .split(/\s*[/;]\s*|\s+-\s+|\s*–\s*|,\s+(?=[a-zA-Z])/)
    .map((s) => s.trim().replace(/^(?:or|ou|o)\s+/i, ""))
    .filter(Boolean)
  const looksLikeList =
    parts.length >= 2 && parts.every((p) => p.split(/\s+/).length <= 5) && !/\d\s*(?:-|to|a)\s*\d/.test(flatten(reference))
  if (looksLikeList) for (const p of parts) out.push({ text: p, kind: "alternative" })
  return out
}

export interface ScoreOptions {
  readonly index: ScoreIndex
  /** The bar to clear, usually SPOKEN_PASS_BAR[difficulty]. */
  readonly need: number
  /** Listen in this language; detected from the card when omitted. */
  readonly lang?: Locale
}

/** Score a spoken or typed answer against an open card (SPEC §5.5). */
export const score = (spoken: string, card: JudgedText, opts: ScoreOptions): ScoreResult => {
  const heard = spoken.trim()
  const reference = (card.accept || card.answer).trim()
  const lang = opts.lang && PACKS[opts.lang] ? opts.lang : detect(`${card.question} ${reference}`)
  const need = opts.need
  const empty: ScoreResult = { score: 0, need, pass: false, near: false, heard, matched: [], missed: [], lang }
  if (!heard || !reference) return empty

  // An answer that is only "Oui." leaves no terms to weigh: read it as the verdict it is.
  const refVerdict = termsOf(reference, lang, { index: opts.index }).length ? null : bareVerdict(reference, lang)
  if (refVerdict != null) {
    const said = matchTrueFalse(heard, lang)
    const pass = said != null && said === refVerdict
    return { ...empty, score: pass ? 1 : 0, pass }
  }

  const quantitative = isQuantitative(card.question, termsOf(reference, lang, { index: opts.index }))
  let spokenTerms = termsOf(heard, lang, { index: opts.index, ranges: false, quantitative })
  if (!spokenTerms.length) return empty
  spokenTerms = expandAcronyms(spokenTerms, reference, lang)

  const askedKeys = new Set(termsOf(card.question, lang, { index: opts.index }).map((t) => t.key))
  const wholeWeight = weigh(termsOf(reference, lang, { index: opts.index, quantitative }))

  let best: { score: number; matched: Array<Term>; missed: Array<Term> } | null = null
  for (const target of targets(reference)) {
    const terms = termsOf(target.text, lang, { index: opts.index, quantitative })
    if (!terms.length) continue
    if (terms.some((t) => !askedKeys.has(t.key))) {
      for (const t of terms) {
        // Options offered in the question ("~5mm? ~10mm? ~15mm?") do not give the answer away.
        if (quantitative && t.num != null) continue
        if (askedKeys.has(t.key)) t.weight *= CONTEXT_DISCOUNT
      }
    }
    const r = scoreAgainst(terms, spokenTerms)
    let credit = 1
    if (target.kind === "sentence" || target.kind === "lead") {
      const share = weigh(terms) / Math.max(1, wholeWeight)
      const floor = target.kind === "lead" ? 0.86 : 0.8
      credit = floor + (1 - floor) * Math.min(1, share * 2)
    }
    const value = r.score * credit
    if (!best || value > best.score) best = { score: value, matched: r.matched, missed: r.missed }
  }
  if (!best) return empty

  const s = Math.round(best.score * 1000) / 1000
  return {
    score: s,
    need,
    pass: s >= need,
    near: s < need && s >= need * NEAR_RATIO,
    heard,
    matched: best.matched.map((t) => t.w),
    missed: best.missed.map((t) => t.w),
    lang,
  }
}

/** The bar for a colour (SPEC REP-22). */
export const barFor = (difficulty: Difficulty): number => SPOKEN_PASS_BAR[difficulty]

/** Which option a spoken or typed answer names: its letter or its text. -1 when none. */
export const matchChoice = (spoken: string, choices: ReadonlyArray<string>, opts: { index: ScoreIndex; lang?: Locale }): number => {
  const heard = flatten(spoken)
  if (!heard || !choices.length) return -1
  const lang = opts.lang ?? detect(spoken)
  const letters = "abcde"
  const solo = heard.replace(/[^a-z0-9]/g, "")
  if (solo.length === 1 && letters.indexOf(solo) >= 0 && letters.indexOf(solo) < choices.length) return letters.indexOf(solo)
  const spokenTerms = termsOf(heard, lang, { index: opts.index, ranges: false })
  let best = -1
  let bestScore = 0
  choices.forEach((c, i) => {
    const r = scoreAgainst(termsOf(c, lang, { index: opts.index }), spokenTerms)
    if (r.score > bestScore) {
      bestScore = r.score
      best = i
    }
  })
  return bestScore >= 0.6 ? best : -1
}
