import { Fragment } from "react"
import { BODY_AT, FACE_AT, FACE_SCALE, PLATES } from "@/game/dice-css"
import { EYE } from "@/game/dice-look"
import { sideFace, type DieSide } from "./die"

/*
 * A die thrown, as a cube of CSS (SPEC TRV-12): the one that game/dice-css.ts
 * moves, frame by frame, along the planned flight. It is made of the flat
 * die's own parts (styles.css), so that lying at rest it is the flat die:
 *   .die3d         its resting place, and the eye: a `perspective` from
 *                  straight above it, as near as three.js's camera
 *   .die3d-shadow  its shadow on the felt
 *   .die3d-cube    what is moved
 *   .die3d-body    per side, the die's body: its rim shows round the face,
 *                  and its bevel (.die3d-bevel) is turned to the light
 *   .die3d-face    per side, the face, a bevel's width proud of the body
 *   .die3d-core    plain ivory inside, seen where three rounded corners meet
 * Nothing is placed here: everything is at rest, unseen, until it is played.
 */

/* Sheets across each axis, kept inside the body plates (which they would cut through). */
const CORE = ["", "rotateY(90deg)", "rotateX(90deg)"].flatMap((turn) => [-0.3, 0.3].map((at) => ({ turn, at })))

export function DieCube({ sides, size }: { /** Its six faces; the first is the one it lands on. */ readonly sides: ReadonlyArray<DieSide>; readonly size: number }) {
  return (
    <div className="die3d" style={{ "--s": `${size}px`, perspective: `${EYE * size}px` } as React.CSSProperties}>
      <div className="die3d-shadow" />
      <div className="die3d-cube">
        {CORE.map(({ turn, at }) => (
          <div key={`${turn}${at}`} className="die3d-core" style={{ transform: `${turn} translateZ(${at * size}px) scale(${2 * BODY_AT})` }} />
        ))}
        {PLATES.map(({ turn }, i) => (
          <Fragment key={turn}>
            <div className="die3d-body" style={{ transform: `${turn} translateZ(${BODY_AT * size}px)` }}>
              <div className="die3d-bevel" />
            </div>
            <div className="die-face die3d-face" style={{ transform: `${turn} translateZ(${FACE_AT * size}px) scale(${FACE_SCALE})` }}>
              {sideFace(sides[i] ?? "choose", size)}
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  )
}
