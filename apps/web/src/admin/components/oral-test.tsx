import type { AdminCard } from "@vet-rounds/api"
import type { Card, Locale } from "@vet-rounds/domain"
import { barFor, makeIndex, score } from "@vet-rounds/judge"
import { useMemo, useState } from "react"
import { Panel } from "@/components/ui/panel"
import { Status } from "@/components/ui/status"
import { Input, Select } from "@/components/ui/input"
import { useI18n } from "@/i18n"

/**
 * Type what a player might say and see how the oral judge scores it against
 * this card's colour, to tune "accepted orally" (SPEC ADM-26).
 */
export function OralTest({ card, bank }: { readonly card: Card; readonly bank: ReadonlyArray<AdminCard> }) {
  const { t } = useI18n()
  const [heard, setHeard] = useState("")
  const [lang, setLang] = useState<Locale>("en")
  // Rare words weigh more: the index is built from the whole bank, as in play.
  const index = useMemo(() => makeIndex(bank.map((c) => ({ question: c.card.locales.en.prompt, answer: c.card.locales.en.answer }))), [bank])
  const loc = card.locales[lang] ?? card.locales.en
  const result = heard.trim() ? score(heard, { question: loc.prompt, answer: loc.answer, accept: loc.accept }, { index, need: barFor(card.difficulty), lang }) : null

  return (
    <Panel className="flex flex-col gap-3 text-sm">
      <h2 className="font-sans font-bold text-foreground">{t("admin.oralTest")}</h2>
      <p className="text-xs text-muted-foreground">{t("admin.oralTestLead")}</p>
      <div className="flex gap-2">
        <Input value={heard} onChange={(e) => setHeard(e.target.value)} placeholder={t("admin.oralTestPlaceholder")} aria-label={t("admin.oralTest")} />
        <Select className="shrink-0" value={lang} onChange={(e) => setLang(e.target.value as Locale)} aria-label={t("admin.previewLanguage")}>
          <option value="en">EN</option>
          <option value="fr">FR</option>
          <option value="es">ES</option>
        </Select>
      </div>
      {result && (
        <p role="status">
          <Status tone={result.pass ? "good" : "alert"}>{result.pass ? t("admin.oralPass") : t("admin.oralFail")}</Status> · {t("admin.oralScore", { score: Math.round(result.score * 100), need: Math.round(result.need * 100) })}
          {result.missed.length > 0 && <span className="block text-xs text-muted-foreground">{t("admin.oralMissed", { terms: result.missed.join(", ") })}</span>}
        </p>
      )}
    </Panel>
  )
}
