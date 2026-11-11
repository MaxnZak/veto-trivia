import { cn } from "cn"

/*
 * A banner (Tapis): felt night for information, ivory for good news or an
 * offer, red for an error. An icon, the text, then actions; the text takes
 * the room and wraps, the actions stay together.
 */
export type BannerTone = "info" | "good" | "error"

const TONE: Record<BannerTone, string> = {
  info: "bg-felt-night text-ivory [.light_&]:bg-felt",
  // On the ivory of the light theme, the raised ivory and a fine border keep it visible.
  good: "surface [.light_&]:border-2 [.light_&]:border-border [.light_&]:bg-ivory-raised",
  error: "bg-card-red text-white",
}

export function Banner({ tone = "info", icon, children, actions, className, role = "status" }: { readonly tone?: BannerTone; readonly icon?: React.ReactNode; readonly children: React.ReactNode; readonly actions?: React.ReactNode; readonly className?: string; readonly role?: "status" | "alert" }) {
  return (
    <div role={role} className={cn("flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-[15px] font-semibold [&_svg]:size-[18px] [&_svg]:shrink-0", TONE[tone], className)}>
      {icon}
      <div className="min-w-0 flex-[1_1_16rem]">{children}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
