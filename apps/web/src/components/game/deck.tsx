import { cn } from "cn"
import { CardBack } from "./playing-card"

/*
 * The deck, set on the felt before the first throw of a game (Tapis).
 *
 * The shuffle (spec): when a game starts, the pile is cut and riffled once,
 * in about one second.
 *   0 to 260 ms      the cut: every other card slides out to the left, the
 *                    others to the right, two packets leaning away from each
 *                    other (46 % of a card to each side, 6 degrees).
 *   320 to 1020 ms   the riffle: the cards fall back on the pile one by one,
 *                    alternately from each packet, 80 ms apart, 300 ms each.
 * It uses the table's single ease-out curve and moves transforms only. It is
 * decoration (hidden from assistive technology) and never holds the game: the
 * dice can be thrown while it plays. It plays only for a game started on this
 * screen (`shuffle`); after a reload, or with reduced motion, the pile is
 * simply there, squared.
 */
const CARDS = [0, 1, 2, 3, 4, 5]

export function Deck({ shuffle = false, className }: { readonly shuffle?: boolean | undefined; readonly className?: string | undefined }) {
  return (
    <div aria-hidden="true" className={cn("deck relative aspect-[5/7] w-[84px]", shuffle && "deck-shuffle", className)}>
      {CARDS.map((j) => (
        // Each card sits a little higher than the one below: the thickness of the pile.
        <div key={j} className="absolute inset-0" style={{ "--j": j, "--side": j % 2 === 0 ? -1 : 1, translate: `${j * 0.5}px ${j * -1.5}px` } as React.CSSProperties}>
          <CardBack small className="size-full" />
        </div>
      ))}
    </div>
  )
}
