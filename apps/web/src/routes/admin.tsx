import { createFileRoute, Link, Navigate, Outlet } from "@tanstack/react-router"
import { useAdminReports, useMe } from "@/api/queries"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"

/** A tab of the admin space: the open one is underlined in brass (felt in the light theme). */
const tab =
  "-mb-0.5 shrink-0 border-b-[3px] border-transparent py-3 text-sm font-semibold whitespace-nowrap text-muted-foreground transition-colors duration-150 ease-ui hover:text-foreground [&.active]:border-brass [&.active]:font-bold [&.active]:text-foreground [.light_&.active]:border-felt"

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
      <nav className="-mt-2 flex gap-6 overflow-x-auto border-b-2" aria-label={t("admin.title")}>
        <Link to="/admin" activeOptions={{ exact: true }} className={tab}>
          {t("admin.inventory")}
        </Link>
        <Link to="/admin/cards" className={tab}>
          {t("admin.cards")}
        </Link>
        <Link to="/admin/inbox" className={`${tab} inline-flex items-center gap-2`}>
          {t("inbox.title")}
          {unread > 0 && (
            <span className="inline-grid h-[22px] min-w-[22px] place-items-center rounded-full bg-card-red px-1.5 text-xs font-bold text-white" aria-label={t("inbox.unread", { n: unread })}>
              {unread}
            </span>
          )}
        </Link>
      </nav>
      <Outlet />
    </div>
  )
}
