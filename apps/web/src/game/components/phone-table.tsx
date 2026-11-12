import type { GameState } from "@vet-rounds/domain"
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react"
import { Die, sideFace } from "@/components/game/die"
import { cn } from "cn"
import { useDiceFaces } from "../dice-faces"
import { layDice, type ThrowStyle } from "../dice-loader"
import { CLEAR_MS, GAME_CLEAR, readMs, useAfter, usePhoneDice, type Clear, type PhoneStage } from "../phone-sequence"
import { flatMs, REST_TILT, ROW, type DieName } from "../throw"
import { useCompact } from "../use-compact"
import { DiceFlight } from "./dice-flight"
import { TurnStrip } from "./question"

/*
 * The middle of the table, which on a phone is the whole table (SPEC TRV-12,
 * TRV-21): there is no tray, so the dice are thrown here, where the card
 * lies. It is the same planned throw as on a wide screen, drawn by the same
 * renderers, from above, with smaller dice side by side, thrown up the
 * screen from where the thumb is (`ROW` in throw.ts).
 *
 * The dice are laid over the table, never in the way of a press. While a
 * "choose" face waits for its choice they have a row of their own above the
 * choices, under the name of who plays; once the turn is ready to draw they
 * are thrown in the card's own place (measured from the card, `.deck`), over
 * the outline of the card to come, so that nothing around them moves when
 * they come nor when the card takes their place. The card is kept away until
 * they are cleared (phone-sequence.ts says when, styles.css how):
 *   swept    both slide off to the right, turning, as a hand would clear
 *            them, and the card is dealt in after them
 *   corners  the card comes first, and each die shrinks into the corner where
 *            the card turned over has its index: the discipline top left, the
 *            difficulty bottom right. They stay there until the card is drawn.
 * The card is whatever `.deck` the children show: this only says, by
 * `data-dice`, where the sequence is.
 *
 * On a wide screen it is a plain box round its children.
 */

/** The dice of a phone: three quarters of the tray's. */
export const PHONE_DIE = 84
/** A die become an index of the card: how wide, and how far its centre is from the card's edges. */
const INDEX = { size: 40, inset: 40 }
const ORDER: ReadonlyArray<DieName> = ["discipline", "difficulty"]

export function PhoneTable({ state, clear = GAME_CLEAR, shown, onStage, className, children }: { readonly state: GameState; /** How the dice are cleared away, for the lab; the game plays GAME_CLEAR. */ readonly clear?: Clear | undefined; /** How throws are shown, for the lab; the game leaves it to the device. */ readonly shown?: ThrowStyle | undefined; /** Told where the sequence is as it moves on, before anything of it is painted: the lab keeps its animations to its own clock. */ readonly onStage?: ((stage: PhoneStage) => void) | undefined; readonly className?: string | undefined; readonly children: ReactNode }) {
  const compact = useCompact()
  const table = useRef<HTMLDivElement>(null)
  const lying = useRef<HTMLDivElement>(null)
  // The time the dice lie there, then the time they take to leave, are CSS animations of an empty element (styles.css).
  const clock = useRef<HTMLSpanElement>(null)
  const { stage, throws, plan, style, pack, onRead, onCleared } = usePhoneDice(state, compact, shown)
  const { landed, sides, names } = useDiceFaces(state, plan?.difficulty.count ?? 0)
  // three.js is built for a phone's table as it is for a tray, and given back when the table is left.
  useEffect(() => (compact ? layDice() : undefined), [compact])

  // On the table: until they are cleared; as indexes on the card, for as long as it waits to be drawn.
  const out = plan !== null && (stage === "shown" || stage === "clearing" || (stage === "cleared" && clear === "corners"))
  useAfter(clock, "dice-beat", plan ? readMs(plan) : 0, stage === "shown" && throws, onRead)
  useAfter(clock, "dice-clear", CLEAR_MS[clear], stage === "clearing" && throws, onCleared)

  useLayoutEffect(() => onStage?.(stage), [stage, onStage])
  // Where each die goes to become an index: measured as the clearing starts, when the card is in its place.
  useLayoutEffect(() => {
    if (stage !== "clearing" || clear !== "corners") return
    const card = table.current?.querySelector<HTMLElement>(".deck")
    if (!card) return
    // The card is still on its way in (smaller, for now): its place is its middle and its own size.
    const box = card.getBoundingClientRect()
    const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    const reach = { x: card.offsetWidth / 2 - INDEX.inset, y: card.offsetHeight / 2 - INDEX.inset }
    for (const figure of lying.current?.querySelectorAll<HTMLElement>("[data-die]") ?? []) {
      const die = figure.querySelector(".die")?.getBoundingClientRect()
      if (!die) continue
      // The discipline top left, the difficulty bottom right.
      const side = figure.dataset["die"] === "discipline" ? -1 : 1
      figure.style.setProperty("--to-x", `${middle.x + side * reach.x - (die.left + die.width / 2)}px`)
      figure.style.setProperty("--to-y", `${middle.y + side * reach.y - (die.top + die.height / 2)}px`)
    }
  }, [stage, clear])

  const over = state.phase === "ready"
  // Where the card lies, for the dice to be thrown there: measured before anything is painted, and again if the screen changes size.
  useLayoutEffect(() => {
    const dice = lying.current
    if (!out || !over || !dice) return
    const measure = () => {
      const card = table.current?.querySelector<HTMLElement>(".deck")
      const box = table.current?.getBoundingClientRect()
      if (!card || !box) return delete dice.dataset["placed"]
      // Its own size, not its box: a card on its way in is smaller for now.
      const at = card.getBoundingClientRect()
      const place = { left: at.left + at.width / 2 - box.left - card.offsetWidth / 2, top: at.top + at.height / 2 - box.top - card.offsetHeight / 2 }
      Object.assign(dice.style, { left: `${place.left}px`, top: `${place.top}px`, width: `${card.offsetWidth}px`, height: `${card.offsetHeight}px` })
      dice.dataset["placed"] = ""
    }
    measure()
    addEventListener("resize", measure)
    return () => removeEventListener("resize", measure)
  }, [out, over, throws])
  const flat = plan ? flatMs(plan) : 0
  const thrown = plan ? ORDER.flatMap((die) => (plan[die] ? [{ die, flight: plan[die] }] : [])) : []
  return (
    <div ref={table} className={cn("relative", className)} data-dice={stage === "none" ? undefined : stage} data-clear={stage === "none" ? undefined : clear} data-pack={pack && stage !== "none" ? "" : undefined}>
      {out && (
        <div
          ref={lying}
          key={throws}
          aria-hidden={over}
          className={cn("phone-dice group flex w-full flex-col items-center gap-4", over && "absolute inset-x-0 top-0 z-10 justify-center")}
          style={{ "--beat": `${readMs(plan)}ms`, "--clear": `${CLEAR_MS[clear]}ms`, "--to-k": INDEX.size / PHONE_DIE } as React.CSSProperties}
        >
          <span ref={clock} className="motion-clock" />
          {/* The outline of the card to come, under the dice: it goes as they leave. */}
          {over && <span aria-hidden="true" className="phone-dice-place pointer-events-none absolute inset-0 hidden rounded-3xl border-2 border-dashed border-brass/45 group-data-[placed]:block" />}
          {/* The name of who plays, above the choices; over the card's place, the strip above it already says it. */}
          {!over && (
            <div className="flex w-full justify-center">
              <TurnStrip state={state} />
            </div>
          )}
          <div className="flex justify-center">
            {thrown.map(({ die, flight }, i) => (
              // As far apart as the throw was planned for.
              <div key={die} data-die={die} className="flex justify-center" style={{ width: ROW.slot[0] * PHONE_DIE, "--i": i, "--spin": i === 0 ? "150deg" : "-120deg", "--drift": i === 0 ? "-14px" : "18px" } as React.CSSProperties}>
                <Die flown={{ restMs: flight.restMs, flatMs: flat }} face={sideFace(landed[die], PHONE_DIE)} size={PHONE_DIE} tilt={REST_TILT[die]} label={names[die]} />
              </div>
            ))}
            <DiceFlight plan={plan} sides={sides} size={PHONE_DIE} shown={style === "three" ? "three" : "css"} />
          </div>
        </div>
      )}
      {children}
    </div>
  )
}
