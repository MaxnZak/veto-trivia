import { Minus, Plus } from "lucide-react"
import { cn } from "cn"

/*
 * A counter (Tapis): two round ivory buttons on either side of a large figure.
 * The buttons stop at the bounds; the figure is read out as it changes.
 */
export function Stepper({
  value,
  onChange,
  min,
  max,
  label,
  fewerLabel,
  moreLabel,
  className,
}: {
  readonly value: number
  readonly onChange: (value: number) => void
  readonly min: number
  readonly max: number
  /** Accessible name of the group, e.g. "Escapes". */
  readonly label: string
  readonly fewerLabel: string
  readonly moreLabel: string
  readonly className?: string | undefined
}) {
  const button = "grid size-12 cursor-pointer place-items-center rounded-full bg-ivory text-ink shadow-[0_4px_0_#c7bea3] transition-[transform,box-shadow] duration-150 ease-ui active:translate-y-1 active:shadow-none disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none [.surface_&]:bg-felt [.surface_&]:text-ivory [.surface_&]:shadow-[0_4px_0_var(--felt-night)]"
  return (
    <div role="group" aria-label={label} className={cn("inline-flex items-center gap-3", className)}>
      <button type="button" className={button} aria-label={fewerLabel} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus className="size-[18px]" />
      </button>
      <output aria-live="polite" className="min-w-10 text-center font-display text-[2.5rem] leading-none text-heading tabular-nums">
        {value}
      </output>
      <button type="button" className={button} aria-label={moreLabel} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus className="size-[18px]" />
      </button>
    </div>
  )
}
