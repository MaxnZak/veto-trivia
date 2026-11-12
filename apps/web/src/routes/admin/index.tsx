import type { BankName } from "@vet-rounds/domain"
import { DIFFICULTIES, DISCIPLINES } from "@vet-rounds/domain"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useState } from "react"
import { useAdminCards, useAdminReports, useAdminStats } from "@/api/queries"
import { colourRates, currentTallies, useThresholds } from "@/admin/calibration"
import { Input } from "@/components/ui/input"
import { counters, inventoryCsv, piles, WEAK_PILE } from "@/admin/inventory"
import type { CardFilters } from "@/admin/filters"
import { Braces, Download } from "lucide-react"
import { Chip } from "@/components/game/chip"
import { DisciplineIcon } from "@/components/game/game-icon"
import { Button } from "@/components/ui/button"
import { Segmented } from "@/components/ui/segmented"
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
  const stats = useAdminStats(true)
  const [thresholds, setThresholds] = useThresholds()
  const [bank, setBank] = useState<BankName>("full")

  if (!cards.data) return <p>{cards.isError ? t("error.generic") : t("common.loading")}</p>
  const grid = piles(cards.data, bank)
  const c = counters(cards.data, bank)
  const today = new Date().toISOString().slice(0, 10)
  const rates = colourRates(cards.data, currentTallies(cards.data, stats.data ?? []), thresholds)
  const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)} %`)

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[2.5rem] leading-tight">{t("admin.inventory")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            label={t("admin.bank")}
            value={bank}
            onChange={setBank}
            options={[
              { value: "full", label: t("admin.bank.full") },
              { value: "demo", label: t("admin.bank.demo") },
            ]}
          />
          <Button size="sm" variant="outline" onClick={() => download(`the-vet-rounds-cards-${today}.csv`, inventoryCsv(cards.data), "text/csv;charset=utf-8")}>
            <Download />
            {t("admin.exportCsv")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => download(`the-vet-rounds-cards-${today}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), cards: cards.data }, null, 2), "application/json")}
          >
            <Braces />
            {t("admin.exportJson")}
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <Link to="/admin/inbox" className={count}>
          <dt className="text-sm font-bold text-muted-foreground">{t("admin.count.openReports")}</dt>
          <dd className="font-display text-3xl leading-none text-heading tabular-nums">{reports.data?.filter((r) => r.status === "new" || r.status === "in_progress").length ?? "…"}</dd>
        </Link>
        <Count bank={bank} label={t("admin.count.total")} value={c.total} search={{}} />
        <Count bank={bank} label={t("admin.status.published")} value={c.published} search={{ status: "published" }} lead />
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
        <h2 className="text-2xl">{t("admin.grid")}</h2>
        <p className="text-sm text-muted-foreground">{t("admin.gridLead", { n: WEAK_PILE[bank] })}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b-2 border-brass [.light_&]:border-felt">
                <th className="py-2 pr-3 font-bold">{t("record.discipline")}</th>
                {DIFFICULTIES.map((d) => (
                  <th key={d} className="px-2 font-bold">
                    <span className="inline-flex items-center gap-2">
                      <Chip difficulty={d} size={22} />
                      {labels.difficulty(d)}
                    </span>
                  </th>
                ))}
                <th className="px-2 font-bold">{t("record.total")}</th>
              </tr>
            </thead>
            <tbody>
              {DISCIPLINES.map((discipline) => {
                const row = grid.filter((p) => p.discipline === discipline)
                return (
                  <tr key={discipline} className="border-b">
                    <td className="py-2 pr-3">
                      <span className="inline-flex items-center gap-2">
                        <DisciplineIcon discipline={discipline} className="size-5" />
                        {labels.discipline(discipline)}
                      </span>
                    </td>
                    {row.map((p) => (
                      <td key={p.difficulty} className="px-1 py-1">
                        <Link
                          to="/admin/cards"
                          search={{ bank, discipline, difficulty: p.difficulty, status: "published" }}
                          aria-label={t("admin.pileLabel", { discipline: labels.discipline(discipline), difficulty: labels.difficulty(p.difficulty), n: p.published })}
                          className={cn(
                            "block rounded-lg px-2 py-1 transition-colors duration-150 ease-ui hover:bg-muted",
                            p.level === "empty" && "bg-card-red/25 font-bold text-error-text",
                            p.level === "weak" && "bg-card-red/10 font-bold text-error-text",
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
                <td className="py-1 pr-3 font-bold">{t("record.total")}</td>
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

      <section className="flex flex-col gap-3" aria-label={t("calib.title")}>
        <h2 className="text-2xl">{t("calib.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("calib.overviewLead")}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b-2 border-brass [.light_&]:border-felt">
                <th className="py-2 pr-3 font-bold">{t("admin.difficulty")}</th>
                <th className="pr-3 font-bold">{t("calib.real")}</th>
                <th className="pr-3 font-bold">{t("calib.expected")}</th>
                <th className="pr-3 font-bold">{t("calib.answersLabel")}</th>
                <th className="pr-3 font-bold">{t("calib.easier")}</th>
                <th className="pr-3 font-bold">{t("calib.harder")}</th>
              </tr>
            </thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.difficulty} className="border-b">
                  <td className="py-2 pr-3">
                    <span className="inline-flex items-center gap-2">
                      <Chip difficulty={r.difficulty} size={22} />
                      {labels.difficulty(r.difficulty)}
                    </span>
                  </td>
                  <td className="py-2 pr-3 font-medium">{pct(r.rate)}</td>
                  <td className="py-2 pr-3">{pct(r.expected)}</td>
                  <td className="py-2 pr-3">{r.answers}</td>
                  <td className="py-2 pr-3">
                    <Link to="/admin/cards" search={{ bank: "full", difficulty: r.difficulty, calibration: "easier", sort: "gap" }} className="font-bold underline underline-offset-4 hover:text-brass [.light_&]:hover:text-felt">
                      {r.easier}
                    </Link>
                  </td>
                  <td className="py-2 pr-3">
                    <Link to="/admin/cards" search={{ bank: "full", difficulty: r.difficulty, calibration: "harder", sort: "gap" }} className="font-bold underline underline-offset-4 hover:text-brass [.light_&]:hover:text-felt">
                      {r.harder}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-end gap-4 text-sm">
          <label className="flex flex-col gap-1">
            <span className="font-bold">{t("calib.minAnswers")}</span>
            <Input type="number" min={1} max={1000} className="w-28" value={thresholds.minAnswers} onChange={(e) => setThresholds({ ...thresholds, minAnswers: Math.max(1, Math.min(1000, Math.round(Number(e.target.value) || 1))) })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-bold">{t("calib.gapPoints")}</span>
            <Input type="number" min={1} max={100} className="w-28" value={thresholds.gapPoints} onChange={(e) => setThresholds({ ...thresholds, gapPoints: Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 1))) })} />
          </label>
        </div>
      </section>
    </div>
  )
}

/** One figure of the inventory; it opens the list of the cards it counts. */
function Count({ bank, label, value, search, lead }: { readonly bank: BankName; readonly label: string; readonly value: number; readonly search: CardFilters; readonly lead?: boolean | undefined }) {
  return (
    <Link to="/admin/cards" search={{ bank, ...search }} className={count}>
      <dt className="text-sm font-bold text-muted-foreground">{label}</dt>
      <dd className={cn("font-display text-3xl leading-none text-heading tabular-nums", lead && "text-brass [.light_&]:text-[#8c7116]")}>{value}</dd>
    </Link>
  )
}

/** A figure tile: a panel of the table that lights its outline on hover. */
const count = "flex flex-col gap-2 rounded-2xl border-2 border-transparent bg-muted p-4 transition-colors duration-150 ease-ui hover:border-brass [.light_&]:border-border [.light_&]:hover:border-felt"
