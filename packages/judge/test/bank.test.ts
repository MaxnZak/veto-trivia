import { DIFFICULTIES, SPOKEN_PASS_BAR, type Difficulty } from "@vet-rounds/domain"
import { describe, expect, it } from "vitest"
import { detect, judgePick, score, termsOf, type JudgedText } from "../src/index.ts"
import { cards, index, textOf } from "./bank-index.ts"

/*
 * The contract of SPEC §5.5, measured on all 1,429 real cards (English).
 * These floors are the old app's measurements: anything that makes the scorer
 * more generous shows up first in "rejects the nearest wrong answer".
 */

const texts = cards.map((c) => ({ card: c, text: textOf(c.locales.en) satisfies JudgedText }))
const opts = (d: Difficulty) => ({ index, need: SPOKEN_PASS_BAR[d] })

/** What a player who knows it says: the sentence with the most unusual words the question did not give away. */
const coreOf = (t: JudgedText): string => {
  const sentences = t.answer.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 3)
  if (sentences.length <= 1) return t.answer
  const asked = new Set(termsOf(t.question, detect(t.question), { index }).map((x) => x.key))
  let best = sentences[0] as string
  let bestScore = -1
  for (const s of sentences) {
    const terms = termsOf(s, detect(s), { index })
    const novel = terms.filter((x) => !asked.has(x.key))
    const v = novel.reduce((a, x) => a + x.weight, 0) / Math.max(4, terms.length)
    if (v > bestScore) {
      bestScore = v
      best = s
    }
  }
  return best
}

const firstSentence = (s: string) => (s.split(/(?<=[.!?])\s+/)[0] ?? "").trim().toLowerCase()

describe("§5.5 measured on the whole bank", () => {
  const stats = Object.fromEntries(DIFFICULTIES.map((d) => [d, { n: 0, read: 0, core: 0, tested: 0, rejected: 0 }])) as Record<Difficulty, { n: number; read: number; core: number; tested: number; rejected: number }>

  const keys = new Map(texts.map((t) => [t, new Set(termsOf(t.text.answer, detect(t.text.answer), { index }).map((x) => x.key))]))
  for (const t of texts.filter((x) => x.card.type === "open")) {
    const d = t.card.difficulty
    const r = stats[d]
    r.n++
    if (score(t.text.accept ?? t.text.answer, t.text, opts(d)).pass) r.read++
    if (score(coreOf(t.text), t.text, opts(d)).pass) r.core++

    // The closest wrong answer in the same discipline, by shared terms.
    const mine = keys.get(t) as Set<string>
    let other: (typeof texts)[number] | null = null
    let overlap = -1
    for (const o of texts) {
      if (o === t || o.card.category !== t.card.category) continue
      const theirs = keys.get(o) as Set<string>
      let shared = 0
      for (const k of theirs) if (mine.has(k)) shared++
      const v = shared / Math.max(1, Math.min(mine.size, theirs.size))
      if (v > overlap) {
        overlap = v
        other = o
      }
    }
    if (other && firstSentence(other.text.answer) !== firstSentence(t.text.answer)) {
      r.tested++
      if (!score(other.text.answer, t.text, opts(d)).pass) r.rejected++
    }
  }

  const floors: Record<Difficulty, { read: number; core: number; reject: number }> = {
    green: { read: 1, core: 0.95, reject: 0.95 },
    yellow: { read: 1, core: 0.98, reject: 0.93 },
    orange: { read: 1, core: 0.98, reject: 0.9 },
    red: { read: 1, core: 0.98, reject: 0.86 },
  }

  for (const d of DIFFICULTIES) {
    it(`${d}: reading the answer passes, saying the core passes, the nearest wrong answer is rejected`, () => {
      const r = stats[d]
      const f = floors[d]
      expect(r.read / r.n, "reads out loud").toBeGreaterThanOrEqual(f.read)
      expect(r.core / r.n, "says the core").toBeGreaterThanOrEqual(f.core)
      expect(r.rejected / r.tested, "rejects nearest wrong").toBeGreaterThanOrEqual(f.reject)
    })
  }

  it("REP-25 saying the right option of every card answered by picking passes, saying the other verdict does not", () => {
    for (const c of cards.filter((x) => x.type !== "open")) {
      const en = c.locales.en
      const right = en.correctIndex as number
      const said = c.type === "true_false" ? (right === 0 ? "true" : "false") : ((en.choices as ReadonlyArray<string>)[right] as string)
      expect(judgePick(said, en, { index, lang: "en" }).pass, c.id).toBe(true)
      if (c.type === "true_false") expect(judgePick(right === 0 ? "false" : "true", en, { index, lang: "en" }).pass, c.id).toBe(false)
    }
  })
})
