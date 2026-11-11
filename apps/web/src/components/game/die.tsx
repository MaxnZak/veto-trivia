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
 * A die given a `roll` has just been thrown (SPEC TRV-12): it is a real cube,
 * six faces in 3D. It comes in from `from`, high above the felt, tumbling on
 * three axes, hits the table, bounces twice and tips onto `face`, which ends
 * flat to the eye: at rest the cube is exactly the die seen from above. The
 * face it lands on is given, never chosen here; `faces` are the five others.
 * The motion is in styles.css. Give the die a new `key` for each throw, so
 * the throw plays again.
 *
 * A die given `flown` has been thrown too, but by the physics (game/throw.ts)
 * and drawn by three.js over the table (game/dice-scene.ts): this one is the
 * flat die it becomes, kept out of sight until the other has come to rest.
 */
export interface DieRoll {
  /** How long the die takes to come to rest, in milliseconds. */
  readonly ms: number
  /** The five other faces of the cube (fewer are repeated). */
  readonly faces: ReadonlyArray<React.ReactNode>
  /** Where it comes from and how it tumbles (see game/throw-paths.ts). */
  readonly from?: ThrowPath | undefined
}

/** In die sizes from where it rests (x right, y down), and the degrees it turns on each axis before lying still. */
export interface ThrowPath {
  readonly x: number
  readonly y: number
  /** Flat on the table, around the vertical axis. */
  readonly spin: number
  /** Head over heels, around the two axes of the table. */
  readonly rx: number
  readonly ry: number
}

const half = "calc(var(--s) * 0.5)"
/* Where the five other faces sit on the cube; the landed face is the one towards the eye. */
const SIDES = ["rotateY(90deg)", "rotateY(-90deg)", "rotateX(90deg)", "rotateX(-90deg)", "rotateY(180deg)"].map((turn, i) => ({ transform: `${turn} translateZ(${half})`, shade: [0.07, 0.16, 0.04, 0.2, 0.12][i] }))
/*
 * The faces are rounded, so they leave a hole at each corner of the cube.
 * Plain ivory sheets inside, four across each axis (the outer ones smaller,
 * and none reaching the faces, which they would cut through), fill the holes
 * and round the corners off.
 */
const CORE = ["", "rotateY(90deg)", "rotateX(90deg)"].flatMap((turn) => [-0.4, -0.28, 0.28, 0.4].map((at) => `${turn} translateZ(calc(var(--s) * ${at})) scale(${Math.abs(at) > 0.3 ? 0.86 : 0.97})`))

/** When its name may appear (the die drawn by three.js lies still, and is seen from nearly above), and when that die has handed over to this one. */
export interface DieFlown {
  readonly restMs: number
  readonly endMs: number
  readonly fadeMs: number
}

export function Die({ face, size = 112, tilt = 0, scale = 1, lift = 1, label, roll, flown, className }: { readonly face: React.ReactNode; readonly size?: number | undefined; readonly tilt?: number | undefined; readonly scale?: number | undefined; readonly lift?: number | undefined; readonly label?: string | undefined; readonly roll?: DieRoll | undefined; readonly flown?: DieFlown | undefined; readonly className?: string | undefined }) {
  const from = roll?.from ?? { x: 1.2, y: -1.4, spin: -500, rx: 400, ry: 560 }
  const top = (
    <div className="die-body die-top">
      <div className="die-face">{face}</div>
    </div>
  )
  return (
    <figure
      className={cn("inline-flex flex-col items-center gap-5 p-2", roll && "die-thrown", flown && "die-flown", className)}
      style={(roll ? { "--roll": `${roll.ms}ms`, "--x": from.x, "--y": from.y, "--spin": `${from.spin}deg`, "--rx": `${from.rx}deg`, "--ry": `${from.ry}deg` } : flown ? { "--rest": `${flown.restMs}ms`, "--end": `${flown.endMs}ms`, "--fade": `${flown.fadeMs}ms` } : undefined) as React.CSSProperties | undefined}
    >
      <div className="die" style={{ "--s": `${size}px`, "--a": `${tilt}deg`, "--k": scale, "--l": lift } as React.CSSProperties}>
        <div className="die-shadow" />
        {roll ? (
          <div className="die-lift">
            <div className="die-cube die-cube-x">
              <div className="die-cube die-cube-y">
                {CORE.map((transform) => (
                  <div key={transform} aria-hidden="true" className="die-core" style={{ transform }} />
                ))}
                {SIDES.map((side, i) => (
                  <div key={side.transform} aria-hidden="true" className="die-body die-side" style={{ transform: side.transform, "--shade": side.shade } as React.CSSProperties}>
                    <div className="die-face">{roll.faces[i % Math.max(roll.faces.length, 1)]}</div>
                  </div>
                ))}
                {top}
              </div>
            </div>
          </div>
        ) : (
          top
        )}
      </div>
      {label && <figcaption className="text-sm font-bold text-ivory [.light_&]:text-ink">{label}</figcaption>}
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
