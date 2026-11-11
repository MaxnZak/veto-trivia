import { useEffect, useState } from "react"
import { cn } from "cn"

/*
 * Confetti over the table (SPEC TRV-12): a small burst for a card won, a rain
 * for the game. Casino paper: little rectangles in the table's colours and a
 * few tiny chips. It lies above everything, never takes a click, and removes
 * itself once it has fallen. Give it a new `key` for each celebration.
 *
 * Nothing is rendered when the device asks for reduced motion: confetti is
 * only motion. The sounds say the same thing (see cues.ts).
 */

const PLANS = {
  small: { pieces: 28, ms: 1300 },
  big: { pieces: 96, ms: 4000 },
} as const

/** Brass, card red, ivory and the four chip colours; brass and ivory come up most, like the table. */
const COLOURS = ["bg-brass", "bg-ivory", "bg-card-red", "bg-brass", "bg-chip-green", "bg-ivory", "bg-chip-yellow", "bg-chip-orange"] as const
const SHAPES = ["h-3 w-2", "h-2 w-1", "h-3 w-2", "h-2 w-3", "size-3 rounded-full border-2 border-dashed border-ivory"] as const

/** A repeatable stand-in for chance, 0 to 1: rendering must not roll dice, and two bursts need not differ. */
const scatter = (i: number, salt: number): number => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
  return x - Math.floor(x)
}

const still = (): boolean => typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches

export function Confetti({ size }: { readonly size: "small" | "big" }) {
  const { pieces, ms } = PLANS[size]
  const [gone, setGone] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setGone(true), ms)
    return () => clearTimeout(timer)
  }, [ms])
  if (gone || still()) return null

  return (
    <div aria-hidden="true" className={cn("confetti", size === "small" ? "confetti-burst" : "confetti-rain")}>
      {Array.from({ length: pieces }, (_, i) => {
        const r = (n: number) => scatter(i, n)
        const spin = `${Math.round((r(1) - 0.5) * 1440)}deg`
        const style =
          size === "small"
            ? // From one point above the card, up and out, then down.
              { left: "50%", top: "38%", "--dx": `${Math.round((r(2) - 0.5) * 480)}px`, "--up": `${-Math.round(48 + r(3) * 152)}px`, "--fall": `${Math.round(80 + r(4) * 160)}px`, "--t": `${Math.round(700 + r(5) * 400)}ms`, "--d": `${Math.round(r(6) * 80)}ms`, "--r": spin }
            : // From above the screen, across its whole width, at different speeds.
              { left: `${(r(2) * 100).toFixed(1)}%`, top: "-16px", "--dx": `${Math.round((r(3) - 0.5) * 160)}px`, "--t": `${Math.round(1600 + r(4) * 1200)}ms`, "--d": `${Math.round(r(5) * 1000)}ms`, "--r": spin }
        return <i key={i} className={cn(COLOURS[i % COLOURS.length], SHAPES[i % SHAPES.length])} style={style as React.CSSProperties} />
      })}
    </div>
  )
}
