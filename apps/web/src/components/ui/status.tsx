import { cn } from "cn"

/*
 * A status as a dot and quiet text, never a coloured pill (Tapis). The dot
 * carries the meaning: green done or good, brass in progress or to review,
 * red needs attention, hollow for a draft, grey when it no longer counts.
 */
export type StatusTone = "good" | "progress" | "alert" | "draft" | "off"

const DOT: Record<StatusTone, string> = {
  good: "bg-success",
  progress: "bg-brass",
  alert: "bg-card-red",
  draft: "border-2 border-muted-foreground bg-transparent",
  off: "bg-muted-foreground",
}

export function Status({ tone, children, className }: { readonly tone: StatusTone; readonly children: React.ReactNode; readonly className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap", tone === "alert" ? "text-error-text" : tone === "off" ? "text-muted-foreground" : "text-foreground", className)}>
      <i aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", DOT[tone])} />
      {children}
    </span>
  )
}
