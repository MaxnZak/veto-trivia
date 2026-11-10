import type { BankName } from "@vet-rounds/domain"
import { DIFFICULTIES, DISCIPLINES } from "@vet-rounds/domain"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useState } from "react"
import { useAdminCards, useAdminReports } from "@/api/queries"
import { counters, inventoryCsv, piles, WEAK_PILE } from "@/admin/inventory"
import type { CardFilters } from "@/admin/filters"
import { Button } from "@/components/ui/button"
import { download } from "@/cpd/format"
import { useLabels } from "@/game/labels"
import { useI18n } from "@/i18n"
import { cn } from "cn"

export const Route = createFileRoute("/admin/")({ component: Inventory })

/** The state of the bank at a glance; every figure opens the matching list (SPEC ADM-10, ADM-11, ADM-14). */
function Inventory() {
  const { t } = useI18n()
  const labels = useLabels()
  const cards = useAdminCards(true)
  const reports = useAdminReports(true)
  const [bank, setBank] = useState<BankName>("full")

  if (!cards.data) return <p>{cards.isError ? t("error.generic") : t("common.loading")}</p>
  const grid = piles(cards.data, bank)
  const c = counters(cards.data, bank)
  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("admin.inventory")}</h1>
        <div className="flex flex-wrap gap-2">
          <div className="flex gap-1" role="group" aria-label={t("admin.bank")}>
            {(["full", "demo"] as const).map((b) => (
              <Button key={b} size="sm" variant={b === bank ? "secondary" : "ghost"} aria-pressed={b === bank} onClick={() => setBank(b)}>
                {t(b === "full" ? "admin.bank.full" : "admin.bank.demo")}
              </Button>
            ))}
          </div>
          <Button size="sm" variant="outline" onClick={() => download(`the-vet-rounds-cards-${today}.csv`, inventoryCsv(cards.data), "text/csv;charset=utf-8")}>
            {t("admin.exportCsv")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => download(`the-vet-rounds-cards-${today}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), cards: cards.data }, null, 2), "application/json")}
          >
            {t("admin.exportJson")}
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <Link to="/admin/inbox" className="flex flex-col rounded-md border p-3 hover:bg-muted">
          <dt className="text-xs text-muted-foreground">{t("admin.count.openReports")}</dt>
          <dd className="text-2xl font-semibold tabular-nums">{reports.data?.filter((r) => r.status === "new" || r.status === "in_progress").length ?? "…"}</dd>
        </Link>
        <Count bank={bank} label={t("admin.count.total")} value={c.total} search={{}} />
        <Count bank={bank} label={t("admin.status.published")} value={c.published} search={{ status: "published" }} />
        <Count bank={bank} label={t("admin.status.draft")} value={c.drafts} search={{ status: "draft" }} />
        <Count bank={bank} label={t("admin.status.retired")} value={c.retired} search={{ status: "retired" }} />
        <Count bank={bank} label={t("admin.flags")} value={c.flagged} search={{ flagged: true }} />
        <Count bank={bank} label={t("admin.count.stale")} value={c.stale} search={{ translation: "stale" }} />
        <Count bank={bank} label={t("admin.count.machine")} value={c.machine} search={{ translation: "machine" }} />
        <Count bank={bank} label={t("admin.count.missing")} value={c.missing} search={{ translation: "missing" }} />
        <Count bank={bank} label={t("admin.type.open")} value={c.byType.open} search={{ status: "published", type: "open" }} />
        <Count bank={bank} label={t("admin.type.true_false")} value={c.byType.true_false} search={{ status: "published", type: "true_false" }} />
        <Count bank={bank} label={t("admin.type.mcq")} value={c.byType.mcq} search={{ status: "published", type: "mcq" }} />
      </dl>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t("admin.grid")}</h2>
        <p className="text-sm text-muted-foreground">{t("admin.gridLead", { n: WEAK_PILE[bank] })}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b">
                <th className="py-2 pr-3 font-medium">{t("record.discipline")}</th>
                {DIFFICULTIES.map((d) => (
                  <th key={d} className="px-2 font-medium">
                    {labels.difficulty(d)}
                  </th>
                ))}
                <th className="px-2 font-medium">{t("record.total")}</th>
              </tr>
            </thead>
            <tbody>
              {DISCIPLINES.map((discipline) => {
                const row = grid.filter((p) => p.discipline === discipline)
                return (
                  <tr key={discipline} className="border-b">
                    <td className="py-1 pr-3">{labels.discipline(discipline)}</td>
                    {row.map((p) => (
                      <td key={p.difficulty} className="px-1 py-1">
                        <Link
                          to="/admin/cards"
                          search={{ bank, discipline, difficulty: p.difficulty, status: "published" }}
                          aria-label={t("admin.pileLabel", { discipline: labels.discipline(discipline), difficulty: labels.difficulty(p.difficulty), n: p.published })}
                          className={cn(
                            "block rounded-md px-2 py-1 hover:bg-muted",
                            p.level === "empty" && "bg-destructive/15 font-semibold text-destructive",
                            p.level === "weak" && "bg-destructive/5 font-semibold",
                          )}
                        >
                          {p.published}
                          {p.level !== "ok" && <span className="ml-1 text-xs font-normal">{t(p.level === "empty" ? "admin.pileEmpty" : "admin.pileWeak")}</span>}
                        </Link>
                      </td>
                    ))}
                    <td className="px-2 font-medium">{row.reduce((s, p) => s + p.published, 0)}</td>
                  </tr>
                )
              })}
              <tr>
                <td className="py-1 pr-3 font-medium">{t("record.total")}</td>
                {DIFFICULTIES.map((d) => (
                  <td key={d} className="px-2 font-medium">
                    {grid.filter((p) => p.difficulty === d).reduce((s, p) => s + p.published, 0)}
                  </td>
                ))}
                <td className="px-2 font-medium">{c.published}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

/** One figure of the inventory; it opens the list of the cards it counts. */
function Count({ bank, label, value, search }: { readonly bank: BankName; readonly label: string; readonly value: number; readonly search: CardFilters }) {
  return (
    <Link to="/admin/cards" search={{ bank, ...search }} className="flex flex-col rounded-md border p-3 hover:bg-muted">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
    </Link>
  )
}
