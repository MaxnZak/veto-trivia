import { LOCALES, type Card, type Locale } from "@vet-rounds/domain"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { localeOf } from "@/game/view"
import { useLabels } from "@/game/labels"
import { useI18n } from "@/i18n"
import { cn } from "cn"

/**
 * The card as players will see it, in each language (SPEC ADM-21). A stale or
 * missing translation shows the English the game will fall back to.
 */
export function CardPreview({ card }: { readonly card: Card }) {
  const { t } = useI18n()
  const labels = useLabels()
  const [lang, setLang] = useState<Locale>("en")
  const view = localeOf(card, lang)
  const fallback = lang !== "en" && view === card.locales.en
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4" aria-label={t("admin.preview")}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{t("admin.preview")}</h2>
        <div className="flex gap-1" role="group" aria-label={t("admin.previewLanguage")}>
          {LOCALES.map((l) => (
            <Button key={l} size="sm" variant={l === lang ? "secondary" : "ghost"} aria-pressed={l === lang} onClick={() => setLang(l)}>
              {l.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>
      {fallback && <p className="text-xs text-muted-foreground">{t("admin.previewFallback")}</p>}
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded border px-2 py-0.5">{labels.discipline(card.category)}</span>
        <span className="rounded border px-2 py-0.5">
          {labels.difficulty(card.difficulty)} · +{card.points}
        </span>
      </div>
      <p className="text-lg font-semibold">{view.prompt || "…"}</p>
      {view.choices && (
        <ol className="flex flex-col gap-1">
          {view.choices.map((c, i) => (
            <li key={i} className={cn("rounded-md border px-3 py-2 text-sm", i === view.correctIndex && "border-primary font-medium")}>
              {card.type === "mcq" && <span className="mr-2 font-mono">{"ABCDE"[i]}.</span>}
              {c || "…"}
              {i === view.correctIndex && <span className="ml-2 text-xs text-muted-foreground">✓ {t("admin.correct")}</span>}
            </li>
          ))}
        </ol>
      )}
      <div className="rounded-md bg-muted p-3 text-sm">
        <div className="text-xs font-medium uppercase text-muted-foreground">{t("game.answer")}</div>
        <p>{view.answer || "…"}</p>
        {view.explanation && <p className="mt-2 text-muted-foreground">{view.explanation}</p>}
      </div>
    </section>
  )
}
