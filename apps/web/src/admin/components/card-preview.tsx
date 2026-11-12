import { LOCALES, type Card, type Locale } from "@vet-rounds/domain"
import { useState } from "react"
import { Check } from "lucide-react"
import { CardImage } from "@/components/game/card-image"
import { Chip } from "@/components/game/chip"
import { DisciplineIcon } from "@/components/game/game-icon"
import { Segmented } from "@/components/ui/segmented"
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
    <section className="surface flex flex-col gap-4 rounded-2xl p-5 shadow-(--card-shadow) [.surface_&]:border-2 [.surface_&]:shadow-none" aria-label={t("admin.preview")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-sans text-sm font-bold text-foreground">{t("admin.preview")}</h2>
        <Segmented size="sm" label={t("admin.previewLanguage")} value={lang} onChange={setLang} options={LOCALES.map((l) => ({ value: l, label: l.toUpperCase() }))} />
      </div>
      {fallback && <p className="text-xs text-muted-foreground">{t("admin.previewFallback")}</p>}
      <div className="flex flex-wrap items-center gap-3 text-sm font-bold">
        <span className="inline-flex items-center gap-2">
          <DisciplineIcon discipline={card.category} className="size-5" />
          {labels.discipline(card.category)}
        </span>
        <span className="inline-flex items-center gap-2">
          <Chip difficulty={card.difficulty} size={22} />
          {labels.difficulty(card.difficulty)} · +{card.points}
        </span>
      </div>
      <p className="font-display text-lg leading-snug text-heading">{view.prompt || "…"}</p>
      <CardImage path={card.image} />
      {view.choices && (
        <ol className="flex flex-col gap-2">
          {view.choices.map((c, i) => (
            <li key={i} className={cn("flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm", i === view.correctIndex && "border-success font-bold")}>
              {card.type === "mcq" && <span className="font-display text-heading">{"ABCDE"[i]}.</span>}
              <span className="flex-1">{c || "…"}</span>
              {i === view.correctIndex && <Check aria-label={t("admin.correct")} className="size-4 text-success" />}
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-col gap-1 rounded-xl border-2 border-success p-3 text-sm">
        <p className="text-xs font-bold text-muted-foreground">{t("game.answer")}</p>
        <p className="text-base">{view.answer || "…"}</p>
        {view.explanation && <p className="mt-1 text-muted-foreground">{view.explanation}</p>}
      </div>
    </section>
  )
}
