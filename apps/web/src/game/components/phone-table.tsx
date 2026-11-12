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
 * lie over the card's place, exactly where they were, and the card is kept
 * away until they are cleared (phone-sequence.ts says when, styles.css how):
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
  const flat = plan ? flatMs(plan) : 0
  const thrown = plan ? ORDER.flatMap((die) => (plan[die] ? [{ die, flight: plan[die] }] : [])) : []
  return (
    <div ref={table} className={cn("relative", className)} data-dice={stage === "none" ? undefined : stage} data-clear={stage === "none" ? undefined : clear} data-pack={pack && stage !== "none" ? "" : undefined}>
      {out && (
        <div
          ref={lying}
          key={throws}
          aria-hidden={over}
          className={cn("phone-dice flex w-full flex-col items-center gap-4", over && "absolute inset-x-0 top-0 z-10")}
          style={{ "--beat": `${readMs(plan)}ms`, "--clear": `${CLEAR_MS[clear]}ms`, "--to-k": INDEX.size / PHONE_DIE } as React.CSSProperties}
        >
          <span ref={clock} className="motion-clock" />
          {/* The name of who plays: seen above the choices, and only taking its room over the card's own. */}
          <div className={cn("flex w-full justify-center", over && "invisible")}>
            <TurnStrip state={state} />
          </div>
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
