import type { Locale } from "@vet-rounds/domain"
import { LANGUAGES, MARKS, PACKS, UNITS, type LanguagePack } from "./languages.ts"

/** Lower case, no accents, plain punctuation: the shape every comparison happens in. */
export const flatten = (text: string | null | undefined): string =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim()

/** Which of the three languages a text is written in. Ties go to English. */
export const detect = (text: string): Locale => {
  const flat = flatten(text)
  const tokens = flat.split(/[^a-z']+/).filter(Boolean)
  if (!tokens.length) return "en"
  let best: Locale = "en"
  let bestHits = -1
  for (const lang of LANGUAGES) {
    const own = PACKS[lang].ownStop
    let hits = 0
    for (const w of tokens) if (own.has(w)) hits++
    if (MARKS[lang]?.test(flat)) hits++
    if (hits > bestHits) {
      best = lang
      bestHits = hits
    }
  }
  return best
}

/** Units, percentages: phrase-level clean-up before words are split. */
const preclean = (text: string, pack: LanguagePack): string => {
  let s = flatten(text)
  s = s.replace(pack.percent, " % ")
  s = s.replace(/\b(per\s*cent|pour\s*cent|por\s*ciento)\b/g, " % ")
  for (const [re, to] of UNITS) s = s.replace(re, ` ${to} `)
  return s.replace(/\s+/g, " ").trim()
}

export interface Token {
  readonly w: string
  /** The value, when the token is a number. */
  readonly n: number | null
  /** The first word a folded number was said with ("one" in "one point six"). */
  readonly src?: string
  /** How many words the number was said in. */
  readonly span?: number
}

const rawTokens = (s: string): Array<Token> => {
  const out: Array<Token> = []
  const re = /(\d+(?:[.,]\d+)?)|([a-z][a-z']*)|(%)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    if (m[1]) out.push({ w: m[1].replace(",", "."), n: parseFloat(m[1].replace(",", ".")) })
    else out.push({ w: (m[2] ?? m[3]) as string, n: null })
  }
  return out
}

/** "fifteen" -> 15, "quatre vingt dix" -> 90, "one point six" -> 1.6. */
const foldNumbers = (toks: ReadonlyArray<Token>, pack: LanguagePack): Array<Token> => {
  const num = pack.numbers
  const isWord = (t: Token | undefined): t is Token => !!t && t.n == null && Object.prototype.hasOwnProperty.call(num, t.w)
  const val = (t: Token | undefined): number | null => (!t ? null : t.n != null ? t.n : isWord(t) ? (num[t.w] as number) : null)
  const out: Array<Token> = []
  let i = 0

  while (i < toks.length) {
    const start = toks[i] as Token
    let v = val(start)
    if (v == null) {
      out.push(start)
      i++
      continue
    }
    let j = i + 1

    // quatre-vingt(s) = 4 x 20
    if (v < 10 && val(toks[j]) === 20) {
      v = v * 20
      j++
    }
    // dix-sept, soixante-dix: a ten carrying a teen; twenty-five: a ten carrying a unit
    const next = val(toks[j])
    if (v >= 10 && v % 10 === 0 && next != null && next >= 10 && next < 20) {
      v += next
      j++
    } else if (v >= 20 && v % 10 === 0 && next != null && next > 0 && next < 10) {
      v += next
      j++
    }
    // "two hundred and six" — only a written-out hundred, never "90 100" (a range)
    for (;;) {
      const t = toks[j]
      if (!isWord(t)) break
      const mult = num[t.w] as number
      if (!((mult === 100 || mult === 1000) && v < mult)) break
      v *= mult
      j++
      const after = val(toks[j])
      if (after != null && after < v) {
        v += after
        j++
      }
    }
    // "one point six" / "un virgule six"
    const sep = toks[j]
    if (sep && pack.decimal.has(sep.w)) {
      const dec = val(toks[j + 1])
      if (dec != null && dec >= 0) {
        v += dec / Math.pow(10, String(Math.round(dec)).length)
        j += 2
      }
    }
    out.push({ w: String(v), n: v, src: start.w, span: j - i })
    i = j
  }
  return out
}

export const tokenise = (text: string, lang: Locale): Array<Token> => {
  const pack = PACKS[lang]
  return foldNumbers(rawTokens(preclean(text, pack)), pack)
}

/** Shallow stemming: plurals and genders stop being different words. */
export const stem = (w: string, lang: Locale): string => {
  if (w.length < 5) return w
  let s = w
  if (lang === "fr") {
    s = s
      .replace(/(aux)$/, "al")
      .replace(/(eaux)$/, "eau")
      .replace(/(ements?|ments?)$/, "")
      .replace(/(euses?|eurs?)$/, "eur")
      .replace(/(ques?)$/, "que")
      .replace(/(ives?)$/, "if")
      .replace(/(iques?)$/, "ique")
      .replace(/[sx]$/, "")
      .replace(/e$/, "")
  } else if (lang === "es") {
    s = s
      .replace(/(ciones|cion)$/, "cion")
      .replace(/(mente)$/, "")
      .replace(/(es)$/, "")
      .replace(/s$/, "")
      .replace(/[oa]$/, "")
  } else {
    s = s
      .replace(/(ies)$/, "y")
      .replace(/(sses|shes|ches|xes)$/, "")
      .replace(/(ing|edly|ed|ly)$/, "")
      .replace(/s$/, "")
  }
  return s.length >= 3 ? s : w
}

/** 0..1 Levenshtein similarity, so recogniser typos ("arrythmia") still match. */
export const similar = (a: string, b: string): number => {
  if (a === b) return 1
  const la = a.length
  const lb = b.length
  if (!la || !lb) return 0
  if (Math.abs(la - lb) / Math.max(la, lb) > 0.5) return 0
  let prev: Array<number> = Array.from({ length: lb + 1 }, (_, j) => j)
  let cur: Array<number> = new Array<number>(lb + 1).fill(0)
  for (let i = 1; i <= la; i++) {
    cur[0] = i
    const ca = a.charCodeAt(i - 1)
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1
      cur[j] = Math.min((prev[j] as number) + 1, (cur[j - 1] as number) + 1, (prev[j - 1] as number) + cost)
    }
    ;[prev, cur] = [cur, prev]
  }
  return 1 - (prev[lb] as number) / Math.max(la, lb)
}
