import { createRootRoute, Link, Outlet } from "@tanstack/react-router"
import { useMe } from "@/api/queries"
import { LanguageSwitch } from "@/components/language-switch"
import { useCpdAccount } from "@/cpd/account"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"
import { NoticeBar } from "@/lib/notice"
import { UpdateBanner } from "@/lib/update-banner"

export const Route = createRootRoute({ component: Root })

function Root() {
  const { t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  useCpdAccount()
  return (
    <div className="min-h-dvh">
      <header className="flex items-center justify-between gap-4 px-4 py-3 print:hidden">
        <Link to={session ? "/home" : "/"} className="font-semibold">
          {t("app.name")}
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          {session && (
            <Link to="/records" className="text-muted-foreground hover:text-foreground [&.active]:text-foreground">
              {t("nav.records")}
            </Link>
          )}
          {me.data?.isAdmin && (
            <Link to="/admin" className="text-muted-foreground hover:text-foreground [&.active]:text-foreground">
              {t("admin.title")}
            </Link>
          )}
          <LanguageSwitch />
        </nav>
      </header>
      <UpdateBanner />
      <NoticeBar />
      <main className="mx-auto w-full max-w-5xl px-4 py-8 print:max-w-none print:p-0">
        <Outlet />
      </main>
    </div>
  )
}
