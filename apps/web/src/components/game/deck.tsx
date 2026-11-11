import { cn } from "cn"
import { CardBack } from "./playing-card"

/*
 * The face-down card on the table, at the size of the card in play, and the
 * pack it comes from when a game starts (Tapis, SPEC TRV-12).
 *
 * The shuffle: when a game starts, the pack is cut and riffled once, with
 * cards of the real size, where the card to draw will lie. 1.15 s in all.
 *   0 to 280 ms      the cut: every other card slides out to the left, the
 *                    others to the right, two loose packets leaning away
 *                    from each other.
 *   340 to 1150 ms   the riffle: the cards fall back on the middle one by
 *                    one, alternately from each packet, 75 ms apart, 280 ms
 *                    each, the last one on top.
 * It ends as one face-down card: the pack squared, seen from above. The card
 * underneath is that card, and never moves, so the layout does not either.
 *
 * It is decoration (hidden from assistive technology) and never holds the
 * game: the dice can be thrown while it plays. With `shuffle` off, or with
 * reduced motion, the card is simply there.
 */
const PACK = [0, 1, 2, 3, 4, 5, 6, 7]

export function Deck({ shuffle = false, className }: { readonly shuffle?: boolean | undefined; readonly className?: string | undefined }) {
  return (
    // The packets part less on a phone, where the card is as wide as the screen.
    <div aria-hidden="true" className={cn("deck relative aspect-[5/7] [--spread:11%] lg:[--spread:30%]", shuffle && "deck-shuffle", className)}>
      <CardBack className="size-full" />
      {shuffle &&
        PACK.map((j) => (
          <div key={j} className="deck-card absolute inset-0 hidden motion-safe:block" style={{ "--j": j, "--side": j % 2 === 0 ? -1 : 1 } as React.CSSProperties}>
            <CardBack loose className="size-full" />
          </div>
        ))}
    </div>
  )
}
