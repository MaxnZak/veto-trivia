import type { Discipline } from "@vet-rounds/domain"
import { cn } from "cn"
import { GAME_ICON_PATHS, type GameIconName } from "./game-icon-paths"

/** An engraving from game-icons.net, in the current colour. Decorative unless given a label. */
export function GameIcon({ name, className, style, label }: { readonly name: GameIconName; readonly className?: string | undefined; readonly style?: React.CSSProperties | undefined; readonly label?: string | undefined }) {
  return (
    <svg viewBox="0 0 512 512" className={cn("size-[1em] shrink-0", className)} style={style} fill="currentColor" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={GAME_ICON_PATHS[name]} />
    </svg>
  )
}

/** The suit of each discipline: an organ, the virus, the ambulance. */
export const DISCIPLINE_ICON: Readonly<Record<Discipline, GameIconName>> = {
  cardio: "heartOrgan",
  neuro: "brain",
  infect: "virus",
  git: "stomach",
  nephro: "kidneys",
  endo: "butterfly",
  emergency: "ambulance",
}

/** A discipline's engraving in the discipline's own colour. */
export function DisciplineIcon({ discipline, className, label }: { readonly discipline: Discipline; readonly className?: string | undefined; readonly label?: string | undefined }) {
  return <GameIcon name={DISCIPLINE_ICON[discipline]} className={className} style={{ color: `var(--${discipline})` }} {...(label ? { label } : {})} />
}
