import { SPOKEN_PASS_BAR, type Difficulty, type Locale } from "@vet-rounds/domain"
import { describe, expect, it } from "vitest"
import { matchTrueFalse, score } from "../src/index.ts"
import { index } from "./bank-index.ts"

/*
 * A player's actual words, which a sweep of the bank cannot produce: numbers
 * said as words, initials, ranges, near misses, in three languages (SPEC §5.5).
 * `true` must pass; `false` must not pass (a "near" verdict still counts as a
 * fail); "near" must fail inside the right-track band.
 */
type Want = true | false | "near"
interface Case {
  readonly d: Difficulty
  readonly q: string
  readonly a: string
  readonly trials: ReadonlyArray<readonly [string, Want]>
}

const CASES: ReadonlyArray<Case> = [
  { d: "green", a: "The mitral valve.", q: "In the dog, which heart valve is most commonly affected by myxomatous degeneration?",
    trials: [["the mitral valve", true], ["mitral", true], ["the mitral one", true], ["the tricuspid valve", false], ["the aortic valve", false], ["mitral or tricuspid or aortic or pulmonic", false]] },
  { d: "green", a: "Polyuria and polydipsia.", q: "What does PU/PD stand for?",
    trials: [["polyuria and polydipsia", true], ["polyuria polydipsia", true], ["polyuria", "near"], ["drinking and peeing a lot", false]] },
  { d: "yellow", a: "Pimobendan.", q: "Which drug delays the onset of congestive heart failure in stage B2 mitral valve disease?",
    trials: [["pimobendan", true], ["pimobendane", true], ["vetmedin", false], ["furosemide", false]] },
  { d: "green", a: "90 - 100 mmHg.", q: "What is the target systolic blood pressure?",
    trials: [["ninety to a hundred millimetres of mercury", true], ["95 mmhg", true], ["90 to 100", true], ["140 mmhg", false]] },
  { d: "orange", a: "A LA/Ao ratio greater than 1.6 during end-systole is considered abnormal.", q: "What is the upper reference limit of the left atrium to aorta ratio in dogs at end-systole?",
    trials: [["one point six", true], ["1.6", true], ["greater than 1.6", true], ["two point five", false]] },
  { d: "yellow", a: "Cats are at increased risk of thrombus formation when the left atrial diameter exceeds approximately 15–16 mm.", q: "At what approximate diameter of left atrial dilation is a cat considered at risk for thrombus formation: ~5mm? ~10mm? ~15mm?",
    trials: [["fifteen millimetres", true], ["about 15 to 16 mm", true], ["5 mm", false]] },
  { d: "orange", a: "Arrhythmogenic right ventricular cardiomyopathy.", q: "What is the Boxer cardiomyopathy called?",
    trials: [["arrhythmogenic right ventricular cardiomyopathy", true], ["ARVC", true], ["arvc", true], ["dilated cardiomyopathy", false]] },
  { d: "yellow", a: "Hypertrophic cardiomyopathy (HCM).", q: "Which cardiomyopathy is most common in cats?",
    trials: [["HCM", true], ["hypertrophic cardiomyopathy", true], ["DCM", false]] },
  { d: "green", a: "Persian - main coons - ragdoll - sphynx - british shorthair - Norvegian", q: "Name one cat breed which is predisposed to hypertrophic cardiomyopathy (HCM)?",
    trials: [["maine coon", true], ["ragdoll", true], ["a sphynx", true], ["siamese", false]] },
  { d: "yellow", a: "There are multiple P waves present without any corresponding QRS complexes. The QRS complexes are wide and occur at an intrinsic rate of 100 beats per minute. This signifies a third-degree atrioventricular block with a ventricular escape rhythm.", q: "What is the name of the arrhythmia present on this cat's ECG?",
    trials: [["third degree atrioventricular block with a ventricular escape rhythm", true], ["atrial fibrillation", false]] },
  { d: "green", a: "La valve mitrale.", q: "Quelle valve cardiaque est le plus souvent atteinte de dégénérescence myxomateuse chez le chien ?",
    trials: [["la valve mitrale", true], ["mitrale", true], ["la valve tricuspide", false]] },
  { d: "yellow", a: "Le pimobendane, un inodilatateur.", q: "Quel médicament retarde l'insuffisance cardiaque congestive en stade B2 ?",
    trials: [["pimobendane", true], ["le pimobendane", true], ["furosémide", false]] },
  { d: "orange", a: "Un rapport atrium gauche sur aorte supérieur à 1,6 est anormal.", q: "Quelle est la limite supérieure du rapport atrium gauche sur aorte chez le chien ?",
    trials: [["un virgule six", true], ["1,6", true], ["supérieur à 1.6", true], ["trois", false]] },
  { d: "green", a: "Polyurie et polydipsie.", q: "Que signifie PU/PD ?",
    trials: [["polyurie et polydipsie", true], ["polyurie polydipsie", true], ["polyurie", "near"]] },
  { d: "yellow", a: "Les chats sont à risque de thrombus quand le diamètre de l'atrium gauche dépasse environ 15 à 16 mm.", q: "À partir de quel diamètre d'atrium gauche un chat est-il à risque de thrombus ?",
    trials: [["quinze millimètres", true], ["environ 15 à 16 millimètres", true], ["cinq millimètres", false]] },
  { d: "green", a: "La válvula mitral.", q: "¿Qué válvula cardíaca se ve más afectada por la degeneración mixomatosa en el perro?",
    trials: [["la válvula mitral", true], ["mitral", true], ["la válvula tricúspide", false]] },
  { d: "yellow", a: "Pimobendán.", q: "¿Qué fármaco retrasa la insuficiencia cardíaca congestiva en estadio B2?",
    trials: [["pimobendán", true], ["pimobendan", true], ["furosemida", false]] },
  { d: "green", a: "Poliuria y polidipsia.", q: "¿Qué significa PU/PD?",
    trials: [["poliuria y polidipsia", true], ["poliuria polidipsia", true], ["poliuria", "near"]] },
  { d: "orange", a: "Una relación atrio izquierdo aorta mayor de 1,6 se considera anormal.", q: "¿Cuál es el límite superior de la relación atrio izquierdo aorta en perros?",
    trials: [["uno coma seis", true], ["1,6", true], ["dos coma cinco", false]] },
  { d: "green", a: "The mitral valve.", q: "Which valve?", trials: [["", false], ["um", false], ["I have no idea", false]] },
]

describe("§5.5 hand-written cases", () => {
  for (const c of CASES) {
    for (const [said, want] of c.trials) {
      it(`${c.d}: "${said}" → ${String(want)} (${c.a.slice(0, 40)})`, () => {
        const r = score(said, { question: c.q, answer: c.a, accept: null }, { index, need: SPOKEN_PASS_BAR[c.d] })
        if (want === true) expect(r.pass).toBe(true)
        else if (want === "near") expect([r.pass, r.near]).toEqual([false, true])
        else expect(r.pass).toBe(false)
      })
    }
  }

  it("§5.5 known limitation: synonyms are not recognised, the table overrules", () => {
    const r = score(
      "complete AV block",
      { question: "What is the name of the arrhythmia?", answer: "This signifies a third-degree atrioventricular block with a ventricular escape rhythm.", accept: null },
      { index, need: SPOKEN_PASS_BAR.yellow },
    )
    expect(r.pass).toBe(false)
  })

  it("§5.5 the accepted-out-loud field is scored instead of the prose", () => {
    const card = { question: "Above which right atrial pressure is ascites likely?", answer: "Ascites is likely when right atrial pressure rises above 15 mmHg, compared with a normal below 5 mmHg.", accept: "15 mmHg / fifteen" }
    expect(score("fifteen", card, { index, need: SPOKEN_PASS_BAR.yellow }).pass).toBe(true)
  })
})

describe("§5.5 true or false said out loud", () => {
  const SPOKEN: ReadonlyArray<readonly [string, Locale, boolean | null]> = [
    ["true", "en", true], ["false", "en", false], ["that's false", "en", false], ["I think it is true", "en", true],
    ["yes", "en", true], ["no", "en", false], ["it's not true", "en", false], ["not false", "en", true],
    ["true or false? false", "en", false], ["no, that is true", "en", true], ["no, false", "en", false], ["no, not true", "en", false],
    ["vrai", "fr", true], ["faux", "fr", false], ["ce n'est pas vrai", "fr", false], ["non", "fr", false],
    ["verdadero", "es", true], ["falso", "es", false], ["no es cierto", "es", false], ["si", "es", true],
    ["si", "fr", null], ["I have no idea", "en", null], ["no clue", "en", null], ["pimobendan", "en", null], ["", "en", null],
  ]
  for (const [said, lang, want] of SPOKEN) {
    it(`"${said}" [${lang}] → ${String(want)}`, () => expect(matchTrueFalse(said, lang)).toBe(want))
  }
})
