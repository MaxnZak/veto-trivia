import { DIFFICULTIES, POINTS, type Difficulty } from "@vet-rounds/domain"

/*
 * Casino chips of 1 to 4 points (Tapis): the signature of the game. Points
 * are real chips, and chips only ever count points.
 */
export const CHIP: Readonly<Record<Difficulty, { readonly c: string; readonly t: string }>> = {
  green: { c: "var(--chip-green)", t: "#fff" },
  yellow: { c: "var(--chip-yellow)", t: "var(--ink)" },
  orange: { c: "var(--chip-orange)", t: "var(--ink)" },
  red: { c: "var(--chip-red)", t: "#fff" },
}

export function Chip({ difficulty, size = 40, label }: { readonly difficulty: Difficulty; readonly size?: number | undefined; readonly label?: string | undefined }) {
  const { c, t } = CHIP[difficulty]
  return (
    <span className="chip" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} style={{ "--c": c, "--t": t, width: size, height: size, fontSize: Math.round(size * 0.44) } as React.CSSProperties}>
      {POINTS[difficulty]}
    </span>
  )
}

/** A player's points as a pile of chips: as many 4s as possible, then 3, 2, 1. */
export const chipsFor = (points: number): Array<Difficulty> => {
  const out: Array<Difficulty> = []
  let left = points
  for (const d of [...DIFFICULTIES].reverse()) while (left >= POINTS[d]) {
    out.push(d)
    left -= POINTS[d]
  }
  return out
}

export function ChipStack({ points, size = 22, label }: { readonly points: number; readonly size?: number | undefined; readonly label?: string | undefined }) {
  return (
    <span className="chip-stack" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {chipsFor(points).map((d, i) => (
        <Chip key={i} difficulty={d} size={size} />
      ))}
    </span>
  )
}
