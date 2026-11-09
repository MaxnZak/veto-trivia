import { DIFFICULTIES, DISCIPLINES } from "@vet-rounds/domain"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useDeferredValue, useState } from "react"
import { useAdminCards } from "@/api/queries"
import { applyFilters, PAGE_SIZE, parseFilters, type CardFilters } from "@/admin/filters"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useCpdFormat } from "@/cpd/format"
import { useLabels } from "@/game/labels"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"
import { cn } from "cn"

export const Route = createFileRoute("/admin/cards/")({ validateSearch: parseFilters, component: CardList })

/** Every card, searchable in three languages and by id, with filters, sort and pages (SPEC ADM-12). */
function CardList() {
  const { t } = useI18n()
  const labels = useLabels()
  const f = useCpdFormat()
  const filters = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const cards = useAdminCards(true)
  // Typing stays instant; the list follows a beat behind.
  const [q, setQ] = useState(filters.q ?? "")
  const query = useDeferredValue(q)

  /** Change some filters; undefined removes one. Back to page 1. */
  const setFilter = (patch: { readonly [K in keyof CardFilters]?: CardFilters[K] | undefined }) => void navigate({ search: (prev) => parseFilters({ ...prev, ...patch, page: undefined }), replace: true })
  if (!cards.data) return <p>{cards.isError ? t("error.generic") : t("common.loading")}</p>

  const found = applyFilters(cards.data, { ...filters, q: query })
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE))
  const page = Math.min(filters.page ?? 1, pages)
  const shown = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const select = <K extends keyof CardFilters>(key: K, label: string, options: ReadonlyArray<{ value: string; label: string }>) => (
    <select
      className="h-9 rounded-md border bg-transparent px-2 text-sm"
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
    </select>
  )
  const tr = (key: string) => t(key as MessageKey)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("admin.cards")}</h1>
        <Button asChild>
          <Link to="/admin/cards/new">{t("admin.newCard")}</Link>
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <Input
          type="search"
          value={q}
          placeholder={t("admin.searchPlaceholder")}
          aria-label={t("admin.search")}
          onChange={(e) => setQ(e.target.value)}
          onBlur={() => setFilter({ q: q || undefined })}
          onKeyDown={(e) => e.key === "Enter" && setFilter({ q: q || undefined })}
        />
        <div className="flex flex-wrap gap-2">
          {select("bank", t("admin.bank"), [{ value: "full", label: t("admin.bank.full") }, { value: "demo", label: t("admin.bank.demo") }])}
          {select("discipline", t("record.discipline"), DISCIPLINES.map((d) => ({ value: d, label: labels.discipline(d) })))}
          {select("difficulty", t("admin.difficulty"), DIFFICULTIES.map((d) => ({ value: d, label: labels.difficulty(d) })))}
          {select("type", t("admin.type"), ["open", "true_false", "mcq"].map((v) => ({ value: v, label: tr(`admin.type.${v}`) })))}
          {select("status", t("admin.status"), ["draft", "published", "retired"].map((v) => ({ value: v, label: tr(`admin.status.${v}`) })))}
          {select("translation", t("admin.translationFilter"), ["stale", "machine", "reviewed", "missing"].map((v) => ({ value: v, label: tr(`admin.translation.${v}`) })))}
          {select("image", t("admin.image"), [{ value: "with", label: t("admin.image.with") }, { value: "without", label: t("admin.image.without") }])}
          <label className="flex items-center gap-2 rounded-md border px-2 text-sm">
            <input type="checkbox" checked={filters.flagged === true} onChange={(e) => setFilter({ flagged: e.target.checked || undefined })} />
            {t("admin.flaggedOnly")}
          </label>
          {select("sort", t("admin.sort"), [{ value: "updated", label: t("admin.sort.updated") }])}
        </div>
      </div>

      <p className="text-sm text-muted-foreground" role="status">
        {t("admin.found", { n: found.length, all: cards.data.length })}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2 pr-3 font-medium">{t("admin.id")}</th>
              <th className="pr-3 font-medium">{t("game.question")}</th>
              <th className="pr-3 font-medium">{t("admin.difficulty")}</th>
              <th className="pr-3 font-medium">{t("admin.type")}</th>
              <th className="pr-3 font-medium">{t("admin.status")}</th>
              <th className="pr-3 font-medium">FR / ES</th>
              <th className="pr-3 font-medium">{t("admin.updated")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.card.id} className={cn("border-b align-top", c.status !== "published" && "text-muted-foreground")}>
                <td className="py-2 pr-3 font-mono text-xs whitespace-nowrap">
                  <Link to="/admin/cards/$id" params={{ id: c.card.id }} className="underline">
                    {c.card.id}
                  </Link>
                  {c.bank === "demo" && <span className="ml-1 rounded border px-1">{t("admin.bank.demo")}</span>}
                </td>
                <td className="max-w-md pr-3">
                  <span className="line-clamp-2">{c.card.locales.en.prompt}</span>
                  {c.card.flags.length > 0 && <span className="text-xs text-destructive">{t("admin.flagCount", { n: c.card.flags.length })}</span>}
                </td>
                <td className="pr-3 whitespace-nowrap">{labels.difficulty(c.card.difficulty)}</td>
                <td className="pr-3 whitespace-nowrap">{tr(`admin.type.${c.card.type}`)}</td>
                <td className="pr-3 whitespace-nowrap">{tr(`admin.status.${c.status}`)}</td>
                <td className="pr-3 text-xs whitespace-nowrap">
                  {tr(`admin.translation.${c.card.translationStatus.fr}`)} / {tr(`admin.translation.${c.card.translationStatus.es}`)}
                </td>
                <td className="pr-3 text-xs whitespace-nowrap">{f.shortDate(c.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <nav className="flex items-center gap-2 text-sm" aria-label={t("admin.pages")}>
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => void navigate({ search: (prev) => ({ ...prev, page: page - 1 }) })}>
            ←
          </Button>
          <span>{t("admin.page", { page, pages })}</span>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => void navigate({ search: (prev) => ({ ...prev, page: page + 1 }) })}>
            →
          </Button>
        </nav>
      )}
    </div>
  )
}
