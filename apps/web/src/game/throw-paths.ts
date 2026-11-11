import type { ThrowPath } from "@/components/game/die"
import type { ROLL_MS } from "./cues"

/*
 * Where a thrown die comes from and how it tumbles (SPEC TRV-12). The dice
 * leave the middle of the table, to the right of the tray and above their
 * resting place, so each path is given in die sizes from where the die rests
 * (x to the right, y down), with the degrees it turns before lying still:
 * `spin` flat on the table, `rx` and `ry` head over heels. A die coming from
 * the right rolls to the left, so `ry` is the bigger of the two and positive
 * (it unwinds to zero); `rx` goes either way. The difficulty die rests below
 * the other one and comes in lower, so the two never share a path or cover
 * each other in the air, and the path changes from one throw to the next:
 * three per die, taken in turn. Nothing here is random, and nothing decides a
 * result: the engine has already chosen the faces.
 */
const PATHS: Record<keyof typeof ROLL_MS, ReadonlyArray<ThrowPath>> = {
  discipline: [
    { x: 1.5, y: -1.1, spin: -250, rx: 400, ry: 620 },
    { x: 1.9, y: -0.5, spin: 290, rx: -340, ry: 560 },
    { x: 1.1, y: -1.4, spin: -330, rx: 520, ry: 480 },
  ],
  difficulty: [
    { x: 2.2, y: -0.6, spin: 310, rx: -460, ry: 700 },
    { x: 2.6, y: -1.3, spin: -230, rx: 380, ry: 760 },
    { x: 1.8, y: -0.3, spin: 350, rx: -560, ry: 600 },
  ],
}

export const throwPath = (die: keyof typeof ROLL_MS, throws: number): ThrowPath => {
  const paths = PATHS[die]
  return paths[throws % paths.length] as ThrowPath
}
