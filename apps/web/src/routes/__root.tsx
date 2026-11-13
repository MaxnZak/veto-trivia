import { createRootRoute, Link, Outlet, useLocation } from "@tanstack/react-router"
import { useAdminReports, useMe } from "@/api/queries"
import { ConfirmProvider } from "@/components/confirm"
import { LanguageSwitch } from "@/components/language-switch"
import { PhoneMenu } from "@/components/phone-menu"
import { SignOutButton } from "@/components/sign-out"
import { ThemeSwitch } from "@/components/theme-switch"
import { useCpdAccount } from "@/cpd/account"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"
import { NoticeBar } from "@/lib/notice"
import { cn } from "cn"
import { UpdateBanner } from "@/lib/update-banner"

export const Route = createRootRoute({ component: Root })

const navLink = "font-semibold text-muted-foreground transition-colors duration-150 ease-ui hover:text-foreground [&.active]:text-foreground [&.active]:underline [&.active]:decoration-brass [&.active]:decoration-[3px] [&.active]:underline-offset-8 [.light_&.active]:decoration-felt"

function Root() {
  const { t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  const isAdmin = me.data?.isAdmin === true
  const reports = useAdminReports(isAdmin)
  const unread = reports.data?.filter((r) => r.status === "new").length ?? 0
  useCpdAccount()
  // The game, its animation lab and the admin space lay things side by side: they get a wider table.
  const wide = useLocation({ select: (l) => l.pathname.startsWith("/game") || l.pathname.startsWith("/admin") || l.pathname === "/lab" })
  // Preparing a game and playing it are the table alone: no legal footer under them.
  const playing = useLocation({ select: (l) => l.pathname === "/setup" || l.pathname.startsWith("/game") })
  // The animation lab inside its phone frame is the table alone (see routes/lab.tsx).
  const bare = useLocation({ select: (l) => l.pathname === "/lab" && (l.search as { frame?: string }).frame === "phone" })
  if (bare)
    return (
      <ConfirmProvider>
        <main className="min-h-dvh px-4 py-4">
          <Outlet />
        </main>
      </ConfirmProvider>
    )
  return (
    <ConfirmProvider>
      <div className="min-h-dvh">
        <header className="flex items-center gap-x-6 gap-y-3 px-4 py-3 sm:flex-wrap sm:px-6 sm:py-4 print:hidden">
          <Link to={session ? "/home" : "/"} className="font-display text-xl text-heading sm:text-2xl">
            {t("app.name")}
          </Link>
          {session && (
            <nav className="flex flex-wrap items-center gap-5 text-[15px] max-sm:hidden" aria-label={t("app.name")}>
              <Link to="/setup" className={navLink}>
                {t("home.play")}
              </Link>
              <Link to="/records" className={navLink}>
                {t("nav.records")}
              </Link>
              {me.data?.membership?.role === "owner" && (
                <Link to="/practice" className={navLink}>
                  {t("nav.practice")}
                </Link>
              )}
              <Link to="/account" className={navLink}>
                {t("nav.account")}
              </Link>
            </nav>
          )}
          <span className="flex-1" />
          {isAdmin && (
            <Link to="/admin" className={`${navLink} inline-flex items-center gap-2 max-sm:hidden`}>
              {t("admin.title")}
              {unread > 0 && (
                <span aria-hidden="true" className="inline-grid h-[22px] min-w-[22px] place-items-center rounded-full bg-card-red px-1.5 text-xs font-bold text-white">
                  {unread}
                </span>
              )}
            </Link>
          )}
          <span className="contents max-sm:hidden">
            <LanguageSwitch />
            <ThemeSwitch />
            {session && <SignOutButton compact />}
          </span>
          <PhoneMenu
            signedIn={!!session}
            links={
              session
                ? [
                    { to: "/setup", label: t("home.play") },
                    { to: "/records", label: t("nav.records") },
                    ...(me.data?.membership?.role === "owner" ? [{ to: "/practice" as const, label: t("nav.practice") }] : []),
                    { to: "/account", label: t("nav.account") },
                    ...(isAdmin ? [{ to: "/admin" as const, label: t("admin.title"), count: unread }] : []),
                  ]
                : []
            }
          />
        </header>
        <UpdateBanner />
        <NoticeBar />
        <main className={cn("mx-auto w-full px-6 py-8 print:max-w-none print:p-0", wide ? "max-w-[1440px]" : "max-w-5xl")}>
          <Outlet />
        </main>
        {!playing && (
        <footer className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-6 pb-8 text-xs text-muted-foreground print:hidden">
          {/* Each link has a finger's room around it (44 px), as small as it looks. */}
          <nav className="flex flex-wrap gap-x-4 max-sm:-my-3 max-sm:gap-x-2" aria-label={t("legal.notice")}>
            {(["privacy", "terms", "notice"] as const).map((d) => (
              <Link key={d} to="/legal/$doc" params={{ doc: d }} className="underline-offset-2 hover:underline max-sm:inline-flex max-sm:min-h-11 max-sm:items-center max-sm:px-2 max-sm:first:pl-0">
                {t(`legal.${d}`)}
              </Link>
            ))}
          </nav>
          <p>
          {t("footer.iconCredits")}{" "}
          <a href="https://game-icons.net" className="underline underline-offset-2">
            game-icons.net
          </a>{" "}
          (CC BY 3.0)
          </p>
        </footer>
        )}
      </div>
    </ConfirmProvider>
  )
}
