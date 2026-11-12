import { DIFFICULTIES, DISCIPLINES, type DifficultyFace, type DisciplineFace } from "@vet-rounds/domain"

/** Die N-1: one face per discipline plus three "choose" faces (SPEC §4.2). */
export const DISCIPLINE_DIE: ReadonlyArray<DisciplineFace> = [...DISCIPLINES, "choose", "choose", "choose"]

/** Die N-2: one face per colour plus two "choose" faces. */
export const DIFFICULTY_DIE: ReadonlyArray<DifficultyFace> = [...DIFFICULTIES, "choose", "choose"]
