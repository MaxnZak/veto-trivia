import { POINTS, type Difficulty, type Discipline } from "@vet-rounds/domain"
import { cn } from "cn"
import { DisciplineIcon, GameIcon } from "./game-icon"

/*
 * The question card is a playing card (Tapis): 5:7, its value in points and
 * the suit of its discipline in the top-left corner and, upside down, in the
 * bottom-right one. Only what would be printed on a card goes on it: the
 * question, the options, the answer. Commands stay on the table, below it.
 * It is an ivory `surface`, slightly askew, as dealt.
 */
export function PlayingCard({
  discipline,
  difficulty,
  children,
  className,
  style,
  small,
}: {
  readonly discipline: Discipline
  readonly difficulty: Difficulty
  readonly children?: React.ReactNode | undefined
  readonly className?: string | undefined
  readonly style?: React.CSSProperties | undefined
  /** A small card: smaller corner indexes. */
  readonly small?: boolean | undefined
}) {
  const index = (
    <span className={cn("flex flex-col items-center font-display leading-none", small ? "gap-0.5 text-lg" : "gap-1 text-4xl")} style={{ color: `var(--${discipline})` }}>
      {POINTS[difficulty]}
      <DisciplineIcon discipline={discipline} className={small ? "size-3.5" : "size-[30px]"} />
    </span>
  )
  return (
    <article
      className={cn(
        "surface relative flex aspect-[5/7] -rotate-[0.6deg] flex-col rounded-3xl shadow-[0_10px_0_var(--felt-night),0_24px_44px_rgb(0_0_0/0.35)] [.light_&]:shadow-[0_2px_0_#d6cdb2,0_18px_40px_rgb(26_23_18/0.1)]",
        small ? "gap-2 px-7 py-8" : "gap-4 px-14 pt-14 pb-12 lg:px-[60px] lg:pt-[60px] lg:pb-14",
        className,
      )}
      style={style}
    >
      <span className={cn("absolute", small ? "top-2 left-2" : "top-4 left-4")}>{index}</span>
      <span className={cn("absolute rotate-180", small ? "right-2 bottom-2" : "right-4 bottom-4")}>{index}</span>
      {children}
    </article>
  )
}

/**
 * The back of a card: felt, an ivory border, a dashed brass frame, a paw.
 * `loose` is a card of the pack being shuffled: it is in the air, so it has
 * only a thin edge and a close shadow, not the thickness of a card lying on
 * the table.
 */
export function CardBack({ className, style, loose }: { readonly className?: string | undefined; readonly style?: React.CSSProperties | undefined; readonly loose?: boolean | undefined }) {
  return (
    <article
      aria-hidden="true"
      className={cn(
        "relative grid aspect-[5/7] -rotate-[0.6deg] place-items-center rounded-3xl border-[12px] border-ivory bg-felt p-5",
        loose ? "shadow-[0_2px_0_var(--felt-night),0_6px_12px_rgb(0_0_0/0.22)]" : "shadow-[0_10px_0_var(--felt-night),0_24px_44px_rgb(0_0_0/0.35)]",
        className,
      )}
      style={style}
    >
      <div className="grid size-full place-items-center rounded-xl border-[3px] border-dashed border-brass bg-[repeating-linear-gradient(45deg,rgb(255_255_255/0.03)_0_12px,transparent_12px_24px)]">
        <GameIcon name="pawPrint" className="size-24 text-brass" />
      </div>
    </article>
  )
}
