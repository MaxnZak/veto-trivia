import { DIFFICULTIES, DISCIPLINES } from "@vet-rounds/domain"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useDeferredValue, useState } from "react"
import { useAdminCards, useAdminStats } from "@/api/queries"
import { currentTallies, useThresholds } from "@/admin/calibration"
import { calibrationOf, emptyTally, type CalibrationThresholds, type CardTally, type Difficulty } from "@vet-rounds/domain"
import { applyFilters, PAGE_SIZE, parseFilters, type CardFilters } from "@/admin/filters"
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react"
import { Chip } from "@/components/game/chip"
import { Button } from "@/components/ui/button"
import { Status, type StatusTone } from "@/components/ui/status"
import { Input, Select } from "@/components/ui/input"
import { useCpdFormat } from "@/cpd/format"
import { useLabels } from "@/game/labels"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"
import { cn } from "cn"

/** How each state reads in the list: a dot and a word, never a coloured pill. */
const STATUS_TONE: Record<"draft" | "published" | "retired", StatusTone> = { published: "good", draft: "draft", retired: "off" }
const TRANSLATION_TONE: Record<"reviewed" | "machine" | "stale" | "missing", StatusTone> = { reviewed: "good", machine: "progress", stale: "alert", missing: "off" }

export const Route = createFileRoute("/admin/cards/")({ validateSearch: parseFilters, component: CardList })

/** Every card, searchable in three languages and by id, with filters, sort and pages (SPEC ADM-12). */
function CardList() {
  const { t } = useI18n()
  const labels = useLabels()
  const f = useCpdFormat()
  const filters = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const cards = useAdminCards(true)
  const stats = useAdminStats(true)
  const [thresholds] = useThresholds()
  // Typing stays instant; the list follows a beat behind.
  const [q, setQ] = useState(filters.q ?? "")
  const query = useDeferredValue(q)

  /** Change some filters; undefined removes one. Back to page 1. */
  const setFilter = (patch: { readonly [K in keyof CardFilters]?: CardFilters[K] | undefined }) => void navigate({ search: (prev) => parseFilters({ ...prev, ...patch, page: undefined }), replace: true })
  if (!cards.data) return <p>{cards.isError ? t("error.generic") : t("common.loading")}</p>

  const tallies = currentTallies(cards.data, stats.data ?? [])
  const found = applyFilters(cards.data, { ...filters, q: query }, { tallies, thresholds })
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE))
  const page = Math.min(filters.page ?? 1, pages)
  const shown = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const select = <K extends keyof CardFilters>(key: K, label: string, options: ReadonlyArray<{ value: string; label: string }>) => (
    <Select
      // A filter in use is ringed in brass, so the list's narrowing shows at a glance.
      className={cn("rounded-xl", filters[key] !== undefined && "outline-2 outline-offset-2 outline-brass outline-solid [.light_&]:outline-felt")}
      aria-label={label}
      value={String(filters[key] ?? "")}
      onChange={(e) => setFilter({ [key]: e.target.value || undefined })}
    >
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  )
  const tr = (key: string) => t(key as MessageKey)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[2.5rem] leading-tight">{t("admin.cards")}</h1>
        <Button asChild>
          <Link to="/admin/cards/new">
            <Plus />
            {t("admin.newCard")}
          </Link>
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        <span className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-input-foreground opacity-60" />
          <Input
          className="pl-11"
          type="search"
          value={q}
          placeholder={t("admin.searchPlaceholder")}
          aria-label={t("admin.search")}
          onChange={(e) => setQ(e.target.value)}
          onBlur={() => setFilter({ q: q || undefined })}
          onKeyDown={(e) => e.key === "Enter" && setFilter({ q: q || undefined })}
          />
        </span>
        <div className="flex flex-wrap gap-2">
          {select("bank", t("admin.bank"), [{ value: "full", label: t("admin.bank.full") }, { value: "demo", label: t("admin.bank.demo") }])}
          {select("discipline", t("record.discipline"), DISCIPLINES.map((d) => ({ value: d, label: labels.discipline(d) })))}
          {select("difficulty", t("admin.difficulty"), DIFFICULTIES.map((d) => ({ value: d, label: labels.difficulty(d) })))}
          {select("type", t("admin.type"), ["open", "true_false", "mcq"].map((v) => ({ value: v, label: tr(`admin.type.${v}`) })))}
          {select("status", t("admin.status"), ["draft", "published", "retired"].map((v) => ({ value: v, label: tr(`admin.status.${v}`) })))}
          {select("translation", t("admin.translationFilter"), ["stale", "machine", "reviewed", "missing"].map((v) => ({ value: v, label: tr(`admin.translation.${v}`) })))}
          {select("image", t("admin.image"), [{ value: "with", label: t("admin.image.with") }, { value: "without", label: t("admin.image.without") }])}
          <label className={cn("flex h-12 cursor-pointer items-center gap-2 rounded-xl border-2 px-4 text-sm font-bold", filters.flagged === true && "border-brass [.light_&]:border-felt")}>
            <input type="checkbox" className="size-5 accent-brass [.light_&]:accent-felt" checked={filters.flagged === true} onChange={(e) => setFilter({ flagged: e.target.checked || undefined })} />
            {t("admin.flaggedOnly")}
          </label>
          {select("calibration", t("calib.filter"), [
            { value: "off", label: t("calib.off") },
            { value: "easier", label: t("calib.easier") },
            { value: "harder", label: t("calib.harder") },
          ])}
          {select("sort", t("admin.sort"), [
            { value: "updated", label: t("admin.sort.updated") },
            { value: "gap", label: t("calib.sort.gap") },
            { value: "rate", label: t("calib.sort.rate") },
            { value: "draws", label: t("calib.sort.draws") },
            { value: "escapes", label: t("calib.sort.escapes") },
          ])}
        </div>
      </div>

      <p className="text-sm text-muted-foreground" role="status">
        {t("admin.found", { n: found.length, all: cards.data.length })}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-brass [.light_&]:border-felt">
              <th className="py-2 pr-3 font-bold">{t("admin.id")}</th>
              <th className="pr-3 font-bold">{t("game.question")}</th>
              <th className="pr-3 font-bold">{t("admin.difficulty")}</th>
              <th className="hidden md:table-cell pr-3 font-bold">{t("admin.type")}</th>
              <th className="pr-3 font-bold">{t("admin.status")}</th>
              <th className="hidden md:table-cell pr-3 font-bold">{t("calib.rate")}</th>
              <th className="hidden md:table-cell pr-3 font-bold">FR / ES</th>
              <th className="hidden md:table-cell pr-3 font-bold">{t("admin.updated")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.card.id} className={cn("border-b align-top", c.status !== "published" && "text-muted-foreground")}>
                <td className="py-2 pr-3 font-mono text-xs whitespace-nowrap">
                  <Link to="/admin/cards/$id" params={{ id: c.card.id }} className="font-bold underline underline-offset-4 hover:text-brass [.light_&]:hover:text-felt">
                    {c.card.id}
                  </Link>
                  {c.bank === "demo" && <span className="ml-2 font-sans text-muted-foreground">{t("admin.bank.demo")}</span>}
                </td>
                <td className="max-w-md min-w-40 py-2 pr-3">
                  <span className="line-clamp-2">{c.card.locales.en.prompt}</span>
                  {c.card.flags.length > 0 && <span className="block text-xs font-bold text-error-text">{t("admin.flagCount", { n: c.card.flags.length })}</span>}
                </td>
                <td className="py-2 pr-3 whitespace-nowrap">
                  <Chip difficulty={c.card.difficulty} size={22} label={labels.difficulty(c.card.difficulty)} />
                </td>
                <td className="hidden md:table-cell py-2 pr-3 whitespace-nowrap">{tr(`admin.type.${c.card.type}`)}</td>
                <td className="py-2 pr-3">
                  <Status tone={STATUS_TONE[c.status]}>{tr(`admin.status.${c.status}`)}</Status>
                </td>
                <td className="hidden md:table-cell py-2 pr-3 text-xs whitespace-nowrap">
                  <RateCell tally={tallies.get(c.card.id) ?? emptyTally()} difficulty={c.card.difficulty} thresholds={thresholds} />
                </td>
                <td className="hidden md:table-cell py-2 pr-3">
                  <span className="flex flex-col gap-1">
                    {(["fr", "es"] as const).map((l) => (
                      <Status key={l} tone={TRANSLATION_TONE[c.card.translationStatus[l]]} className="text-xs">
                        {l.toUpperCase()} {tr(`admin.translation.${c.card.translationStatus[l]}`)}
                      </Status>
                    ))}
                  </span>
                </td>
                <td className="hidden md:table-cell py-2 pr-3 text-xs whitespace-nowrap">{f.shortDate(c.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <nav className="flex items-center gap-2 text-sm" aria-label={t("admin.pages")}>
          <Button size="icon-sm" variant="outline" aria-label={t("admin.pagePrev")} disabled={page <= 1} onClick={() => void navigate({ search: (prev) => ({ ...prev, page: page - 1 }) })}>
            <ChevronLeft />
          </Button>
          <span>{t("admin.page", { page, pages })}</span>
          <Button size="icon-sm" variant="outline" aria-label={t("admin.pageNext")} disabled={page >= pages} onClick={() => void navigate({ search: (prev) => ({ ...prev, page: page + 1 }) })}>
            <ChevronRight />
          </Button>
        </nav>
      )}
    </div>
  )
}

/** The real pass rate against the colour's, marked when off (SPEC ADM-18, ADM-19). */
function RateCell({ tally, difficulty, thresholds }: { readonly tally: CardTally; readonly difficulty: Difficulty; readonly thresholds: CalibrationThresholds }) {
  const { t } = useI18n()
  const c = calibrationOf(tally, difficulty, thresholds)
  if (c.rate === null) return <span className="text-muted-foreground">—</span>
  return (
    <span title={t("calib.answers", { n: tally.answers })} className={cn(c.verdict === "easier" || c.verdict === "harder" ? "font-bold text-error-text" : c.verdict === "tooFew" && "text-muted-foreground")}>
      {Math.round(c.rate * 100)} % / {Math.round(c.expected * 100)} %{c.verdict === "easier" ? " ↑" : c.verdict === "harder" ? " ↓" : ""}
    </span>
  )
}
