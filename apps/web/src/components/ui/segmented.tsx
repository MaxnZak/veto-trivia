import { cn } from "cn"

/*
 * A segmented control (Tapis): one pill track, the chosen option set on it in
 * ivory (felt green on an ivory surface). For a few mutually exclusive choices:
 * language, game mode, duration, timer.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "default",
  className,
}: {
  readonly options: ReadonlyArray<{ readonly value: T; readonly label: string }>
  readonly value: T
  readonly onChange: (value: T) => void
  /** Accessible name of the group. */
  readonly label: string
  readonly size?: "default" | "sm"
  readonly className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex w-fit max-w-full gap-0.5 rounded-full bg-muted p-1 [.surface_&]:bg-[#e9e2cd]", className)}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "cursor-pointer rounded-full font-semibold whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 ease-ui",
              size === "sm" ? "h-8 px-3 text-sm" : "h-11 px-5",
              on
                ? "bg-ivory font-bold text-ink shadow-[0_3px_0_#c7bea3] [.surface_&]:bg-felt [.surface_&]:text-ivory [.surface_&]:shadow-[0_3px_0_var(--felt-night)]"
                : "text-foreground hover:text-brass [.surface_&]:hover:text-heading",
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
