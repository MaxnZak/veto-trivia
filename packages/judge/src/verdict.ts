import type { Locale } from "@vet-rounds/domain"
import { detect, flatten } from "./text.ts"

/*
 * True / false said out loud, in three languages, with the negations people
 * actually use: "that's false", "it's not true", "ce n'est pas vrai", "no es cierto".
 */

const set = (s: string) => new Set(s.split(/\s+/).filter(Boolean))
const TRUE = set("true vrai vraie verdadero verdadera verdad cierto cierta yes yeah yep yup oui ouais correct correcte correcto correcta")
const FALSE = set("false faux fausse falso falsa no non nope nah incorrect incorrecte incorrecto incorrecta")
const NEG = set("not no non ne n't nt pas jamais never nunca tampoco neither nor ni")
/** "no idea" is not knowing, not an answer of false. */
const SHRUG = set("idea ideas clue clues")

const isNeg = (w: string): boolean => NEG.has(w) || /n't$/.test(w)
/** "si" is yes in Spanish and "if" in French. */
const isVerdictWord = (w: string, lang: Locale): boolean => TRUE.has(w) || FALSE.has(w) || (w === "si" && lang === "es")

const verdicts = (text: string, lang: Locale): Array<boolean> => {
  const ws = flatten(text).split(/[^a-z']+/).filter(Boolean)
  const out: Array<boolean> = []
  ws.forEach((w, i) => {
    const yes = TRUE.has(w) || (w === "si" && lang === "es")
    const nay = FALSE.has(w) && !SHRUG.has(ws[i + 1] ?? "")
    if (!yes && !nay) return
    let v = yes
    for (let j = Math.max(0, i - 2); j < i; j++) {
      const prev = ws[j] as string
      if (!isNeg(prev)) continue
      // "no, false" is emphasis; "no es cierto" is a negation.
      if (i - j === 1 && isVerdictWord(prev, lang)) continue
      v = !v
      break
    }
    out.push(v)
  })
  return out
}

/** What the player said: true, false, or null for neither. The last verdict said is the one meant. */
export const matchTrueFalse = (spoken: string, lang?: Locale): boolean | null => {
  const v = verdicts(spoken, lang ?? detect(spoken))
  return v.length ? (v[v.length - 1] as boolean) : null
}

/** The verdict a one-word answer simply is ("Yes.", "Non.", "Sí."), else null. */
export const bareVerdict = (text: string, lang: Locale): boolean | null => {
  const ws = flatten(text).split(/[^a-z']+/).filter(Boolean)
  if (ws.length !== 1 || !isVerdictWord(ws[0] as string, lang)) return null
  return verdicts(text, lang)[0] ?? null
}
