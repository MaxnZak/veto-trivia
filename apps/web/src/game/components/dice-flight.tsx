import { useEffect, useRef, useState } from "react"
import type { DieSide } from "@/components/game/die"
import { DieCube } from "@/components/game/die-cube"
import { play as playCss } from "../dice-css"
import { diceScene } from "../dice-loader"
import { endMs, flatMs, HANDOVER_MS, type Flight, type Throw } from "../throw"

/*
 * Where the thrown dice are drawn (SPEC TRV-12), laid over the table for the
 * time of a throw: three.js's canvas (dice-scene.ts) or the cubes of CSS
 * (dice-css.ts), which show the same planned throw the same way. It is fixed
 * to the window, so it never makes the page any longer, and lets every click
 * through. Give it a new `key` for each throw.
 *
 * Its clock is a CSS animation of its own (`dice-clock` in styles.css, on an
 * empty element, so that it changes nothing the browser has to work out): the
 * flat dice it melts into appear by a CSS animation too, so both keep time
 * together, and the lab slows, holds and steps the throw like everything else.
 */
export function DiceFlight({ plan, sides, size, shown }: { readonly plan: Throw; /** The six faces of each die thrown, the landed one first. */ readonly sides: { readonly discipline: ReadonlyArray<DieSide>; readonly difficulty: ReadonlyArray<DieSide> }; readonly size: number; /** What draws it. */ readonly shown: "three" | "css" }) {
  const host = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)
  const flat = flatMs(plan)
  const end = endMs(plan)

  useEffect(() => {
    const el = host.current
    const play = shown === "three" ? diceScene()?.play : playCss
    // The flat dice of this throw, where they lie: the discipline die first.
    const at = [...(el?.parentElement?.querySelectorAll<HTMLElement>(".die-flown .die") ?? [])].map((die) => {
      const box = die.getBoundingClientRect()
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    })
    const flights: ReadonlyArray<readonly [Flight, ReadonlyArray<DieSide>]> = [...(plan.discipline ? [[plan.discipline, sides.discipline] as const] : []), [plan.difficulty, sides.difficulty]]
    if (!el || !play || at.length !== flights.length) return
    const clock = el.querySelector(".motion-clock")?.getAnimations?.().find((a) => "animationName" in a && a.animationName === "dice-clock")
    const began = performance.now()
    return play({
      host: el,
      size,
      dice: flights.map(([flight, six], i) => ({ flight, sides: six, x: at[i]?.x ?? 0, y: at[i]?.y ?? 0 })),
      // An animation that is no more (the tray was hidden, say) has no time: the throw is over.
      clock: () => (clock ? Number(clock.currentTime ?? Infinity) : performance.now() - began),
      flatMs: flat,
      endMs: end,
      onEnd: () => setOver(true),
    })
  }, [plan, sides, size, shown, flat, end])

  if (over) return null
  return (
    <div ref={host} aria-hidden="true" className="dice-flight" style={{ "--end": `${end}ms`, "--fade": `${HANDOVER_MS}ms` } as React.CSSProperties}>
      <span className="motion-clock" />
      {shown === "css" && plan.discipline && <DieCube sides={sides.discipline} size={size} />}
      {shown === "css" && <DieCube sides={sides.difficulty} size={size} />}
    </div>
  )
}
