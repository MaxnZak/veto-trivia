import { cn } from "cn"
import { CardBack } from "./playing-card"

/*
 * The face-down card on the table, at the size of the card in play, and the
 * pack it comes from when a game starts (Tapis, SPEC TRV-12).
 *
 * When a game starts the pack is shuffled once, with cards of the real size,
 * where the card to draw will lie. There are several shuffles to choose from
 * (the lab at /lab shows them side by side); the game plays GAME_SHUFFLE.
 * Their motion is in shuffles.css; each lasts 1.15 to 1.4 s:
 *   riffle    the pack is cut in two packets that lean away from each other,
 *             then the cards fall back on the middle one by one, alternately
 *   bridge    a riffle that ends as hands end it: two packets side by side,
 *             the cards slid in alternately until the halves are laced,
 *             then the arch of the bridge, which falls square
 *   wash      the cards are spread face down on the felt, swirled round,
 *             and gathered back into one pack
 *   overhand  the pack is lifted off the table and dropped back on it a few
 *             cards at a time
 * Each ends as one face-down card: the pack squared, seen from above. The
 * card underneath is that card, and never moves, so the layout does not either.
 *
 * It is decoration (hidden from assistive technology) and never holds the
 * game: the dice can be thrown while it plays. With `shuffle` off, or with
 * reduced motion, the card is simply there.
 */
export const SHUFFLES = ["riffle", "bridge", "wash", "overhand"] as const
export type Shuffle = (typeof SHUFFLES)[number]

/** The shuffle the game plays: change this one word to change it. */
export const GAME_SHUFFLE: Shuffle = "riffle"

const PACK = [0, 1, 2, 3, 4, 5, 6, 7]
/*
 * Where each card of the wash lies once spread (in card widths and heights
 * from the pack, and turned by so many degrees), and how far round the pack
 * it has been swirled before it is gathered. Fixed, not random: the same
 * shuffle every time, and nothing to do with the cards drawn.
 */
const WASH = [
  { x: -0.52, y: -0.2, turn: -38, round: 150 },
  { x: 0.46, y: -0.26, turn: 52, round: 215 },
  { x: -0.3, y: 0.24, turn: 24, round: 185 },
  { x: 0.56, y: 0.16, turn: -64, round: 240 },
  { x: -0.6, y: 0.06, turn: 71, round: 170 },
  { x: 0.2, y: -0.32, turn: -19, round: 225 },
  { x: -0.12, y: 0.3, turn: -47, round: 160 },
  { x: 0.34, y: 0.3, turn: 33, round: 200 },
] as const

export function Deck({ shuffle = false, variant = GAME_SHUFFLE, className }: { readonly shuffle?: boolean | undefined; readonly variant?: Shuffle | undefined; readonly className?: string | undefined }) {
  return (
    // The cards travel less on a phone, where the card is as wide as the screen.
    <div aria-hidden="true" className={cn("deck relative aspect-[5/7] [--lift:-30%] [--reach:0.3] [--spread:11%] lg:[--lift:-48%] lg:[--reach:0.62] lg:[--spread:30%]", shuffle && `deck-shuffle deck-${variant}`, className)}>
      <CardBack className="size-full" />
      {shuffle &&
        PACK.map((j) => {
          const wash = WASH[j] ?? WASH[0]
          return (
            <div key={j} className="deck-card absolute inset-0 hidden motion-safe:block" style={{ "--j": j, "--side": j % 2 === 0 ? -1 : 1, "--packet": Math.floor(j / 2), "--x": wash.x, "--y": wash.y, "--turn": `${wash.turn}deg`, "--round": `${wash.round}deg` } as React.CSSProperties}>
              <CardBack loose className="size-full" />
            </div>
          )
        })}
    </div>
  )
}
