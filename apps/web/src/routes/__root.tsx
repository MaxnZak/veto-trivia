import { createRootRoute, Outlet } from "@tanstack/react-router"
import { LanguageSwitch } from "@/components/language-switch"
import { useI18n } from "@/i18n"

export const Route = createRootRoute({ component: Root })

function Root() {
  const { t } = useI18n()
  return (
    <div className="min-h-dvh">
      <header className="flex items-center justify-between px-4 py-3">
        <span className="font-semibold">{t("app.name")}</span>
        <LanguageSwitch />
      </header>
      <main className="mx-auto w-full max-w-xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
