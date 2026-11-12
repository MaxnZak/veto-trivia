import { DIFFICULTIES, type Difficulty, type Discipline } from "@vet-rounds/domain"
import { cn } from "cn"
import { Chip } from "./chip"
import { DisciplineIcon, GameIcon } from "./game-icon"

/*
 * A die seen from above (Tapis, designed with Fable 5.2): ivory, rounded,
 * a bevel lit from the top left, the symbol engraved in its face and its name
 * set down underneath on the felt. `tilt` is its resting angle; `scale` and
 * `lift` raise it (a lifted die is bigger, its shadow further away).
 *
 * A die given `flown` has just been thrown (SPEC TRV-12): by the physics
 * (game/throw.ts), drawn over the table by three.js (game/dice-scene.ts) or as
 * a cube of CSS (die-cube.tsx). This one is the flat die it becomes, kept out
 * of sight until the other has come to rest.
 */
/** When its name appears (the die drawn has stopped), and when this die is put down under that one, which then melts into it. */
export interface DieFlown {
  readonly restMs: number
  readonly flatMs: number
}

export function Die({ face, size = 112, tilt = 0, scale = 1, lift = 1, label, flown, className }: { readonly face: React.ReactNode; readonly size?: number | undefined; readonly tilt?: number | undefined; readonly scale?: number | undefined; readonly lift?: number | undefined; readonly label?: string | undefined; readonly flown?: DieFlown | undefined; readonly className?: string | undefined }) {
  return (
    <figure className={cn("inline-flex flex-col items-center gap-5 p-2", flown && "die-flown", className)} style={(flown ? { "--rest": `${flown.restMs}ms`, "--flat": `${flown.flatMs}ms` } : undefined) as React.CSSProperties | undefined}>
      <div className="die" style={{ "--s": `${size}px`, "--a": `${tilt}deg`, "--k": scale, "--l": lift } as React.CSSProperties}>
        <div className="die-shadow" />
        <div className="die-body">
          <div className="die-face">{face}</div>
        </div>
      </div>
      {label && <figcaption className="text-center text-sm font-bold text-ivory [.light_&]:text-ink">{label}</figcaption>}
    </figure>
  )
}

/** What a face of a die shows: the suit of a discipline, the chip of a difficulty, or the "choose" mark. */
export type DieSide = Discipline | Difficulty | "choose"
export const isDifficulty = (side: DieSide): side is Difficulty => (DIFFICULTIES as ReadonlyArray<string>).includes(side)

/* The faces, sized from the die. game/die-paint.ts paints the same ones for the die drawn by three.js: keep the two alike. */
export const sideFace = (side: DieSide, size = 112) => (side === "choose" ? choiceFace() : isDifficulty(side) ? difficultyFace(side, size) : disciplineFace(side))
export const disciplineFace = (d: Discipline) => <DisciplineIcon discipline={d} className="size-[56%]" />
export const difficultyFace = (f: Difficulty, size = 112) => (
  <span className="die-well">
    <Chip difficulty={f} size={Math.round(size * 0.46)} />
  </span>
)
export const choiceFace = () => <span className="die-question">?</span>
export const restFace = () => <GameIcon name="pawPrint" className="size-[52%] text-brass" />
