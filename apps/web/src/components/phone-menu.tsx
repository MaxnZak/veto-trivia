import { Link, useLocation } from "@tanstack/react-router"
import { Menu, X } from "lucide-react"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { LanguageSwitch } from "@/components/language-switch"
import { SignOutButton } from "@/components/sign-out"
import { ThemeSwitch } from "@/components/theme-switch"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"

/** One entry of the menu: where it goes and its label. */
export interface MenuLink {
  readonly to: "/setup" | "/records" | "/practice" | "/account" | "/admin"
  readonly label: string
  /** A count beside it, such as unread reports. */
  readonly count?: number | undefined
}

/**
 * The header of a phone: the name of the app and one menu button, so the
 * header keeps a single line and the table keeps the screen (SPEC TRV-21).
 * The menu holds what the wide header lays out in a row: the pages, the
 * language, the theme and signing out. It closes on a choice, on Escape,
 * on a tap outside and when the page changes.
 */
export function PhoneMenu({ links, signedIn }: { readonly links: ReadonlyArray<MenuLink>; readonly signedIn: boolean }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const path = useLocation({ select: (l) => l.pathname })
  const [seenPath, setSeenPath] = useState(path)
  if (seenPath !== path) {
    setSeenPath(path)
    setOpen(false)
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") setOpen(false)
  })
  const onDown = useEffectEvent((e: PointerEvent) => {
    if (panel.current && !panel.current.contains(e.target as Node)) setOpen(false)
  })
  useEffect(() => {
    if (!open) return
    window.addEventListener("keydown", onKey)
    window.addEventListener("pointerdown", onDown)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("pointerdown", onDown)
    }
  }, [open])

  return (
    <div ref={panel} className="relative sm:hidden">
      <Button variant="outline" size="icon-sm" aria-expanded={open} aria-controls="phone-menu" aria-label={open ? t("nav.closeMenu") : t("nav.menu")} onClick={() => setOpen((o) => !o)}>
        {open ? <X /> : <Menu />}
      </Button>
      {open && (
        <div id="phone-menu" className="surface absolute top-12 right-0 z-40 flex w-[min(320px,calc(100vw-32px))] flex-col gap-4 rounded-2xl p-4 shadow-[0_8px_0_var(--felt-night)]">
          {links.length > 0 && (
            <nav className="flex flex-col" aria-label={t("nav.menu")}>
              {links.map((l) => (
                <Link key={l.to} to={l.to} className="flex min-h-11 items-center justify-between rounded-xl px-3 font-bold text-ink hover:bg-ivory-raised [&.active]:bg-ivory-raised [&.active]:text-heading">
                  {l.label}
                  {l.count !== undefined && l.count > 0 && <span className="inline-grid h-[22px] min-w-[22px] place-items-center rounded-full bg-card-red px-1.5 text-xs font-bold text-white">{l.count}</span>}
                </Link>
              ))}
            </nav>
          )}
          <div className="flex items-center justify-between gap-3">
            <LanguageSwitch />
            <ThemeSwitch />
          </div>
          {signedIn && <SignOutButton className="w-full" />}
        </div>
      )}
    </div>
  )
}
