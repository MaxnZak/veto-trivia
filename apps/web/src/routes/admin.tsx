import { createFileRoute, Link, Navigate, Outlet } from "@tanstack/react-router"
import { useAdminReports, useMe } from "@/api/queries"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"

export const Route = createFileRoute("/admin")({ component: AdminLayout })

/**
 * The admin space, for administrators only (SPEC ADM-01). The server refuses
 * everyone else anyway; here the space simply does not exist for them.
 */
function AdminLayout() {
  const { t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  const reports = useAdminReports(me.data?.isAdmin === true)
  const unread = reports.data?.filter((r) => r.status === "new").length ?? 0
  if (session === null) return <Navigate to="/" />
  if (!me.data) return <p>{t("common.loading")}</p>
  if (!me.data.isAdmin) return <Navigate to="/" />
  return (
    <div className="flex flex-col gap-6">
      <nav className="flex gap-4 border-b pb-2 text-sm" aria-label={t("admin.title")}>
        <span className="font-semibold">{t("admin.title")}</span>
        <Link to="/admin" activeOptions={{ exact: true }} className="text-muted-foreground hover:text-foreground [&.active]:text-foreground">
          {t("admin.inventory")}
        </Link>
        <Link to="/admin/cards" className="text-muted-foreground hover:text-foreground [&.active]:text-foreground">
          {t("admin.cards")}
        </Link>
        <Link to="/admin/inbox" className="text-muted-foreground hover:text-foreground [&.active]:text-foreground">
          {t("inbox.title")}
          {unread > 0 && (
            <span className="ml-1 rounded-full bg-destructive px-1.5 text-xs text-white" aria-label={t("inbox.unread", { n: unread })}>
              {unread}
            </span>
          )}
        </Link>
      </nav>
      <Outlet />
    </div>
  )
}
