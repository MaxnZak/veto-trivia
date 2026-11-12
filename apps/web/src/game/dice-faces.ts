import type { DifficultyFace, DisciplineFace, GameState } from "@vet-rounds/domain"
import { DIFFICULTY_DIE, DISCIPLINE_DIE } from "@vet-rounds/engine"
import { useMemo } from "react"
import type { DieSide } from "@/components/game/die"
import { useI18n } from "@/i18n"
import { useLabels } from "./labels"

/*
 * What the dice on the table show and are called, wherever they lie: the tray
 * of a wide screen (components/dice-tray.tsx) or the middle of a phone's
 * table (components/phone-table.tsx).
 */

/**
 * The five other faces of the cube, from the real faces of that die (SPEC
 * §4.2) once the landed one is taken out: each different face first, then the
 * doubles ("choose" is on a die more than once). A die with more than five
 * different ones left shows another hand at each throw.
 */
const otherFaces = <T,>(die: ReadonlyArray<T>, landed: T, hand: number): Array<T> => {
  const rest = die.filter((_, i) => i !== die.indexOf(landed))
  const distinct = [...new Set(rest)]
  const doubles = rest.filter((f, i) => rest.indexOf(f) !== i)
  if (distinct.length < 5) return [...distinct, ...doubles].slice(0, 5)
  return [0, 1, 2, 3, 4].map((i) => distinct[(hand + i) % distinct.length] as T)
}

export interface DiceFaces {
  /** The face each die landed on; a one-discipline game never throws the discipline die, it reads as "choose" if asked. */
  readonly landed: { readonly discipline: DisciplineFace; readonly difficulty: DifficultyFace }
  /** The six faces of each die thrown, the landed one first. */
  readonly sides: { readonly discipline: ReadonlyArray<DieSide>; readonly difficulty: ReadonlyArray<DieSide> }
  /** What is written under each die: its face, and what was chosen on a "choose" face. */
  readonly names: { readonly discipline: string; readonly difficulty: string }
}

/** `hand`: which other faces a cube shows. It goes by the throw itself, so the same throw shown again is the same dice. */
export const useDiceFaces = (state: GameState, hand: number): DiceFaces => {
  const { t } = useI18n()
  const labels = useLabels()
  const { dice, discipline, difficulty } = state.turn
  const landed: DiceFaces["landed"] = { discipline: dice?.discipline ?? "choose", difficulty: dice?.difficulty ?? "choose" }
  const sides = useMemo(
    () => ({ discipline: [landed.discipline, ...otherFaces(DISCIPLINE_DIE, landed.discipline, hand)], difficulty: [landed.difficulty, ...otherFaces(DIFFICULTY_DIE, landed.difficulty, hand)] }),
    [landed.discipline, landed.difficulty, hand],
  )
  const chosen = (picked: string | null) => (picked ? `${t("game.choiceFace")} · ${picked}` : t("game.choiceFace"))
  return {
    landed,
    sides,
    names: {
      discipline: landed.discipline === "choose" ? chosen(discipline ? labels.discipline(discipline) : null) : labels.discipline(landed.discipline),
      difficulty: landed.difficulty === "choose" ? chosen(difficulty ? labels.difficulty(difficulty) : null) : labels.difficulty(landed.difficulty),
    },
  }
}
