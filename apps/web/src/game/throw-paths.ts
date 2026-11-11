import type { ROLL_MS } from "./cues"

/*
 * Where a thrown die comes from (SPEC TRV-12). The dice leave the middle of
 * the table, to the right of the tray and above their resting place, so each
 * path is given in die sizes from where the die rests (x to the right, y
 * down), with the degrees it turns before lying still. The difficulty die
 * rests below the other one and comes in lower, so the two never share a path
 * or cover each other in the air, and the path changes from one throw to the next: three per
 * die, taken in turn. Nothing here is random, and nothing decides a result:
 * the engine has already chosen the faces.
 */
type Path = { readonly x: number; readonly y: number; readonly spin: number }

const PATHS: Record<keyof typeof ROLL_MS, ReadonlyArray<Path>> = {
  discipline: [
    { x: 1.5, y: -1.1, spin: -470 },
    { x: 1.9, y: -0.5, spin: 520 },
    { x: 1.1, y: -1.4, spin: -610 },
  ],
  difficulty: [
    { x: 2.2, y: -0.6, spin: 560 },
    { x: 2.6, y: -1.3, spin: -440 },
    { x: 1.8, y: -0.3, spin: 650 },
  ],
}

export const throwPath = (die: keyof typeof ROLL_MS, throws: number): Path => {
  const paths = PATHS[die]
  return paths[throws % paths.length] as Path
}
