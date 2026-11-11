import type { Difficulty, Discipline } from "@vet-rounds/domain"
import { cn } from "cn"
import { Chip } from "./chip"
import { DisciplineIcon, GameIcon } from "./game-icon"

/*
 * A die seen from above (Tapis, designed with Fable 5.2): ivory, rounded,
 * a bevel lit from the top left, the symbol engraved in its face and its name
 * set down underneath on the felt. `tilt` is its resting angle; `scale` and
 * `lift` are there for the roll animation (lifted dice are bigger, their
 * shadow further away).
 */
export function Die({ face, size = 112, tilt = 0, scale = 1, lift = 1, label, className }: { readonly face: React.ReactNode; readonly size?: number | undefined; readonly tilt?: number | undefined; readonly scale?: number | undefined; readonly lift?: number | undefined; readonly label?: string | undefined; readonly className?: string | undefined }) {
  return (
    <figure className={cn("inline-flex flex-col items-center gap-5 p-2", className)}>
      <div className="die" style={{ "--s": `${size}px`, "--a": `${tilt}deg`, "--k": scale, "--l": lift } as React.CSSProperties}>
        <div className="die-shadow" />
        <div className="die-body">
          <div className="die-face">{face}</div>
        </div>
      </div>
      {label && <figcaption className="text-sm font-bold text-ivory [.light_&]:text-ink">{label}</figcaption>}
    </figure>
  )
}

/* The faces, sized from the die. */
export const disciplineFace = (d: Discipline) => <DisciplineIcon discipline={d} className="size-[56%]" />
export const difficultyFace = (f: Difficulty, size = 112) => (
  <span className="die-well">
    <Chip difficulty={f} size={Math.round(size * 0.46)} />
  </span>
)
export const choiceFace = () => <span className="die-question">?</span>
export const restFace = () => <GameIcon name="pawPrint" className="size-[52%] text-brass" />
