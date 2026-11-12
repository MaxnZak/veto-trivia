import { Schema } from "effect"

/** The seven clinical disciplines (SPEC §4.1). Order is the game's display order. */
export const DISCIPLINES = ["cardio", "neuro", "infect", "git", "nephro", "endo", "emergency"] as const

export const Discipline = Schema.Literals(DISCIPLINES)
export type Discipline = typeof Discipline.Type
