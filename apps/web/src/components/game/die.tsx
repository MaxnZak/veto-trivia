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
 * A die given a `roll` has just been thrown (SPEC TRV-12): it comes in from
 * `from`, high above the felt, hits the table, bounces twice and comes to rest
 * on `face` at `tilt` after `ms`. It shows the other `faces` on the way, one
 * per stretch of the flight, and changes face when it hits the table; the face
 * it lands on is given, never chosen here. The motion is in styles.css. Give
 * the die a new `key` for each throw, so the throw plays again.
 */
export interface DieRoll {
  /** How long the die takes to come to rest, in milliseconds. */
  readonly ms: number
  /** Other faces glimpsed while it tumbles. */
  readonly faces: ReadonlyArray<React.ReactNode>
  /** Where it comes from, in die sizes from where it rests, and how many degrees it turns on the way. */
  readonly from?: { readonly x: number; readonly y: number; readonly spin: number } | undefined
}

/*
 * When each glimpsed face shows, as fractions of the roll: two in the air,
 * the third from the first impact (45 %, LAND_AT in game/cues.ts) to the
 * second (72 %). The real face shows from there on.
 */
const GLIMPSES = [
  { on: 0, dur: 0.25 },
  { on: 0.25, dur: 0.2 },
  { on: 0.45, dur: 0.27 },
] as const

export function Die({ face, size = 112, tilt = 0, scale = 1, lift = 1, label, roll, className }: { readonly face: React.ReactNode; readonly size?: number | undefined; readonly tilt?: number | undefined; readonly scale?: number | undefined; readonly lift?: number | undefined; readonly label?: string | undefined; readonly roll?: DieRoll | undefined; readonly className?: string | undefined }) {
  const from = roll?.from ?? { x: 1.2, y: -1.4, spin: -500 }
  return (
    <figure className={cn("inline-flex flex-col items-center gap-5 p-2", roll && "die-thrown", className)} style={roll ? ({ "--roll": `${roll.ms}ms`, "--x": from.x, "--y": from.y, "--spin": `${from.spin}deg` } as React.CSSProperties) : undefined}>
      <div className="die" style={{ "--s": `${size}px`, "--a": `${tilt}deg`, "--k": scale, "--l": lift } as React.CSSProperties}>
        <div className="die-shadow" />
        <div className="die-body">
          <div className="die-face">
            {roll ? (
              <>
                {roll.faces.slice(0, GLIMPSES.length).map((ghost, i) => (
                  <span key={i} aria-hidden="true" className="die-side die-ghost" style={{ "--on": GLIMPSES[i]?.on, "--dur": GLIMPSES[i]?.dur } as React.CSSProperties}>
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
