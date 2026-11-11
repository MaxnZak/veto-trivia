import type { Difficulty, Discipline } from "@vet-rounds/domain"
import { cn } from "cn"
import { Chip } from "./chip"
import { DisciplineIcon, GameIcon } from "./game-icon"

/*
 * A die seen from above (Tapis, designed with Fable 5.2): ivory, rounded,
 * a bevel lit from the top left, the symbol engraved in its face and its name
 * set down underneath on the felt. `tilt` is its resting angle; `scale` and
 * `lift` raise it (a lifted die is bigger, its shadow further away).
 *
 * A die given a `roll` has just been thrown: it tumbles for `ms`, showing the
 * `faces` on the way, and lands on `face` at `tilt` (the motion is in
 * styles.css). Give it a new `key` for each throw, so the roll plays again.
 */
export interface DieRoll {
  /** How long the die takes to settle, in milliseconds. */
  readonly ms: number
  /** Other faces glimpsed while it tumbles. */
  readonly faces: ReadonlyArray<React.ReactNode>
}

export function Die({ face, size = 112, tilt = 0, scale = 1, lift = 1, label, roll, className }: { readonly face: React.ReactNode; readonly size?: number | undefined; readonly tilt?: number | undefined; readonly scale?: number | undefined; readonly lift?: number | undefined; readonly label?: string | undefined; readonly roll?: DieRoll | undefined; readonly className?: string | undefined }) {
  return (
    <figure className={cn("inline-flex flex-col items-center gap-5 p-2", roll && "die-thrown", className)} style={roll ? ({ "--roll": `${roll.ms}ms` } as React.CSSProperties) : undefined}>
      <div className="die" style={{ "--s": `${size}px`, "--a": `${tilt}deg`, "--k": scale, "--l": lift } as React.CSSProperties}>
        <div className="die-shadow" />
        <div className="die-body">
          <div className="die-face">
            {roll ? (
              <>
                {roll.faces.map((ghost, i) => (
                  <span key={i} aria-hidden="true" className="die-side die-ghost" style={{ "--i": i } as React.CSSProperties}>
                    {ghost}
                  </span>
                ))}
                <span className="die-side die-landed">{face}</span>
              </>
            ) : (
              face
            )}
          </div>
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
