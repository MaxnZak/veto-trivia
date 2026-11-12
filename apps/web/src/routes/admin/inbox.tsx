import type { CardReport } from "@vet-rounds/api"
import { REPORT_REASONS, REPORT_STATUSES, type ReportReason, type ReportStatus } from "@vet-rounds/domain"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useAdminCards, useAdminReports, useSetReportStatus } from "@/api/queries"
import { CardForm } from "@/admin/components/card-form"
import { draftOf } from "@/admin/draft"
import { groupByCard } from "@/admin/reports"
import { ArrowRight, Inbox as InboxIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Status, type StatusTone } from "@/components/ui/status"
import { Select } from "@/components/ui/input"
import { useCpdFormat } from "@/cpd/format"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"
import { cn } from "cn"

/** "open" (new and in progress, the default), "all", or one status. */
type StatusFilter = "open" | "all" | ReportStatus

interface InboxSearch {
  readonly status?: StatusFilter
  readonly reason?: ReportReason
  /** The card open beside the inbox. */
  readonly card?: string
}

const parseSearch = (search: Record<string, unknown>): InboxSearch => {
  const status = search["status"]
  const reason = search["reason"]
  const card = search["card"]
  return {
    ...(typeof status === "string" && (status === "all" || (REPORT_STATUSES as ReadonlyArray<string>).includes(status)) ? { status: status as StatusFilter } : {}),
    ...(typeof reason === "string" && (REPORT_REASONS as ReadonlyArray<string>).includes(reason) ? { reason: reason as ReportReason } : {}),
    ...(typeof card === "string" && card ? { card } : {}),
  }
}

export const Route = createFileRoute("/admin/inbox")({ validateSearch: parseSearch, component: Inbox })

const matches = (r: CardReport, f: InboxSearch) => {
  const status = f.status ?? "open"
  if (status === "open" ? r.status !== "new" && r.status !== "in_progress" : status !== "all" && r.status !== status) return false
  return !f.reason || r.reason === f.reason
}

/**
 * The admin inbox: reports grouped by card, filtered by status and reason,
 * with the card open beside it to fix it without losing one's place (SPEC ADM-51..54).
 */
function Inbox() {
  const { t } = useI18n()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const reports = useAdminReports(true)
  const cards = useAdminCards(true)
  const setSearch = (patch: Partial<Record<keyof InboxSearch, string | undefined>>) => void navigate({ search: (prev) => parseSearch({ ...prev, ...patch }), replace: true })

  if (!reports.data || !cards.data) return <p>{reports.isError || cards.isError ? t("error.generic") : t("common.loading")}</p>
  const groups = groupByCard(reports.data.filter((r) => matches(r, search)))
  const open = search.card ? cards.data.find((c) => c.card.id === search.card) : undefined

  return (
    <div className={cn("grid gap-8", open && "xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]")}>
      <section className="flex flex-col gap-4" aria-label={t("inbox.title")}>
        <h1 className="text-[2.5rem] leading-tight">{t("inbox.title")}</h1>
        <div className="flex flex-wrap gap-2">
          <Select aria-label={t("admin.status")} value={search.status ?? "open"} onChange={(e) => setSearch({ status: e.target.value === "open" ? undefined : e.target.value })}>
            <option value="open">{t("inbox.filter.open")}</option>
            <option value="all">{t("inbox.filter.all")}</option>
            {REPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`inbox.status.${s}` as MessageKey)}
              </option>
            ))}
          </Select>
          <Select aria-label={t("inbox.reason")} value={search.reason ?? ""} onChange={(e) => setSearch({ reason: e.target.value || undefined })}>
            <option value="">{t("inbox.reason")}</option>
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {t(`report.reason.${r}` as MessageKey)}
              </option>
            ))}
          </Select>
        </div>
        {groups.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center">
            <InboxIcon aria-hidden="true" className="size-10 text-muted-foreground" />
            <p className="text-muted-foreground">{t("inbox.empty")}</p>
          </div>
        )}
        <ul className="flex flex-col gap-4">
          {groups.map((g) => {
            const card = cards.data.find((c) => c.card.id === g.cardId)
            return (
              <li key={g.cardId} className={cn("flex flex-col gap-3 rounded-2xl border-2 border-transparent bg-muted p-5 [.light_&]:border-border", search.card === g.cardId && "border-brass [.light_&]:border-felt")}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-mono font-bold">{g.cardId}</span>
                  <span className="text-xs text-muted-foreground">{t("inbox.count", { n: g.reports.length })}</span>
                </div>
                <p className="text-sm">{card?.card.locales.en.prompt ?? t("admin.notFound")}</p>
                {card && (
                  <div>
                    <Button size="sm" variant={search.card === g.cardId ? "secondary" : "outline"} aria-pressed={search.card === g.cardId} onClick={() => setSearch({ card: search.card === g.cardId ? undefined : g.cardId })}>
                      {search.card === g.cardId ? t("inbox.closeCard") : t("inbox.openCard")}
                    </Button>
                  </div>
                )}
                <ul className="flex flex-col">
                  {g.reports.map((r) => (
                    <ReportRow key={r.id} report={r} currentVersion={card?.version ?? null} />
                  ))}
                </ul>
              </li>
            )
          })}
        </ul>
      </section>

      {open && (
        <section className="flex flex-col gap-3" aria-label={open.card.id}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-mono text-[1.75rem] font-bold text-heading">{open.card.id}</h2>
            <Link to="/admin/cards/$id" params={{ id: open.card.id }} className="inline-flex items-center gap-1 text-sm font-semibold underline underline-offset-4">
              {t("inbox.fullPage")}
              <ArrowRight className="size-4" />
            </Link>
          </div>
          <CardForm key={open.card.id} initial={draftOf(open)} existing={open} bank={cards.data} onSaved={() => undefined} />
        </section>
      )}
    </div>
  )
}

/** New needs attention, in progress is being handled, resolved is done, dismissed no longer counts. */
const REPORT_TONE: Record<ReportStatus, StatusTone> = { new: "alert", in_progress: "progress", resolved: "good", dismissed: "off" }

const NEXT: Readonly<Record<ReportStatus, ReadonlyArray<{ status: ReportStatus; label: MessageKey }>>> = {
  new: [
    { status: "in_progress", label: "inbox.take" },
    { status: "resolved", label: "inbox.resolve" },
    { status: "dismissed", label: "inbox.dismiss" },
  ],
  in_progress: [
    { status: "resolved", label: "inbox.resolve" },
    { status: "dismissed", label: "inbox.dismiss" },
    { status: "new", label: "inbox.reopen" },
  ],
  resolved: [{ status: "new", label: "inbox.reopen" }],
  dismissed: [{ status: "new", label: "inbox.reopen" }],
}

/** One report: what, in which language, from whom, and where it stands (SPEC ADM-52, ADM-54). */
function ReportRow({ report: r, currentVersion }: { readonly report: CardReport; readonly currentVersion: number | null }) {
  const { t } = useI18n()
  const f = useCpdFormat()
  const set = useSetReportStatus()
  return (
    <li className="flex flex-col gap-2 border-t pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Status tone={REPORT_TONE[r.status]}>{t(`inbox.status.${r.status}` as MessageKey)}</Status>
        <span className="font-bold">{t(`report.reason.${r.reason}` as MessageKey)}</span>
        <span className="text-xs text-muted-foreground">
          {r.lang.toUpperCase()} · {f.stamp(r.createdAt)}
        </span>
      </div>
      {r.comment && <p className="whitespace-pre-wrap">{r.comment}</p>}
      <p className="text-xs text-muted-foreground">
        {t("inbox.from", { name: r.reporterName ?? "—", practice: r.practiceName ?? "—" })}
        {currentVersion !== null && r.cardVersion !== currentVersion && ` · ${t("inbox.olderVersion", { v: r.cardVersion })}`}
        {r.handledBy && r.handledAt !== null && ` · ${t("inbox.handled", { by: r.handledBy, stamp: f.stamp(r.handledAt) })}`}
      </p>
      <div className="-ml-3 flex flex-wrap gap-1">
        {NEXT[r.status].map((n) => (
          <Button key={n.status} size="sm" variant="ghost" disabled={set.isPending} onClick={() => set.mutate({ id: r.id, status: n.status })}>
            {t(n.label)}
          </Button>
        ))}
      </div>
    </li>
  )
}
