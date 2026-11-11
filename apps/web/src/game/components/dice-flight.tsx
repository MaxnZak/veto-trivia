import { useEffect, useRef, useState } from "react"
import type { DieSide } from "@/components/game/die"
import { diceScene } from "../dice-loader"
import { HANDOVER_MS, lastRestMs, type Flight, type Throw } from "../throw"

/*
 * The canvas the thrown dice are drawn on (SPEC TRV-12, see dice-scene.ts),
 * laid over the table, around the path of the dice, for the time of a throw.
 * It is fixed to the window, so it never makes the page any longer, and lets
 * every click through. Give it a new `key` for each throw.
 *
 * Its clock is a CSS animation of its own (`dice-clock` in styles.css): the
 * flat dice it hands over to appear by CSS animations too, so both keep time
 * together, and the lab slows, holds and steps the throw like everything else.
 */
export function DiceFlight({ plan, sides, size }: { readonly plan: Throw; /** The six faces of each die thrown, the landed one first. */ readonly sides: { readonly discipline: ReadonlyArray<DieSide>; readonly difficulty: ReadonlyArray<DieSide> }; readonly size: number }) {
  const host = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)
  const restMs = lastRestMs(plan)
  const endMs = restMs + HANDOVER_MS

  useEffect(() => {
    const el = host.current
    const scene = diceScene()
    // The flat dice of this throw, where they lie: the discipline die first.
    const at = [...(el?.parentElement?.querySelectorAll<HTMLElement>(".die-flown .die") ?? [])].map((die) => {
      const box = die.getBoundingClientRect()
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    })
    const flights: ReadonlyArray<readonly [Flight, ReadonlyArray<DieSide>]> = [...(plan.discipline ? [[plan.discipline, sides.discipline] as const] : []), [plan.difficulty, sides.difficulty]]
    if (!el || !scene || at.length !== flights.length) return
    const clock = el.getAnimations?.().find((a) => "animationName" in a && a.animationName === "dice-clock")
    const began = performance.now()
    return scene.play({
      host: el,
      size,
      dice: flights.map(([flight, six], i) => ({ flight, sides: six, x: at[i]?.x ?? 0, y: at[i]?.y ?? 0 })),
      // An animation that is no more (the tray was hidden, say) has no time: the throw is over.
      clock: () => (clock ? Number(clock.currentTime ?? Infinity) : performance.now() - began),
      restMs,
      endMs,
      onEnd: () => setOver(true),
    })
  }, [plan, sides, size, restMs, endMs])

  if (over) return null
  return <div ref={host} aria-hidden="true" className="dice-flight" style={{ "--end": `${endMs}ms`, "--fade": `${HANDOVER_MS}ms` } as React.CSSProperties} />
}
