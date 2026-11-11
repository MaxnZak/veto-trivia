import type { AdminCard, CardStats } from "@vet-rounds/api"
import { calibrationOf, type CalibrationThresholds } from "@vet-rounds/domain"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"
import { Panel } from "@/components/ui/panel"
import { cn } from "cn"

/**
 * How the card plays in real games against its colour (SPEC ADM-19). Totals
 * for earlier wordings stay readable, each with its version (ADM-27).
 */
export function CalibrationPanel({ card, stats, thresholds }: { readonly card: AdminCard; readonly stats: ReadonlyArray<CardStats>; readonly thresholds: CalibrationThresholds }) {
  const { t } = useI18n()
  const mine = stats.filter((s) => s.cardId === card.card.id).sort((a, b) => b.statsVersion - a.statsVersion)
  const current = mine.find((s) => s.statsVersion === card.statsVersion)
  const earlier = mine.filter((s) => s.statsVersion !== card.statsVersion)
  const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)} %`)

  const line = (s: CardStats) => {
    const c = calibrationOf(s, card.card.difficulty, thresholds)
    return (
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
        <Stat label={t("calib.sort.draws")} value={String(s.draws)} />
        <Stat label={t("calib.sort.escapes")} value={String(s.escapes)} />
        <Stat label={t("calib.answersLabel")} value={String(s.answers)} />
        <Stat label={t("calib.rate")} value={`${pct(c.rate)} / ${pct(c.expected)}`} />
        <Stat label={t("calib.steals")} value={`${s.stealsCorrect}/${s.steals}`} />
        <Stat label={t("calib.verdict")} value={t(`calib.verdict.${c.verdict}` as MessageKey, { n: thresholds.minAnswers })} strong={c.verdict === "easier" || c.verdict === "harder"} />
      </dl>
    )
  }

  return (
    <Panel role="region" className="flex flex-col gap-3 text-sm" aria-label={t("calib.title")}>
      <h2 className="text-2xl">{t("calib.title")}</h2>
      <p className="text-xs text-muted-foreground">{t("calib.lead")}</p>
      {current ? line(current) : <p className="text-muted-foreground">{t("calib.none")}</p>}
      {earlier.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">{t("calib.earlier", { n: earlier.length })}</summary>
          <ul className="mt-2 flex flex-col gap-3">
            {earlier.map((s) => (
              <li key={s.statsVersion}>
                <p className="mb-1 text-xs font-bold">{t("calib.wording", { v: s.statsVersion })}</p>
                {line(s)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  )
}

function Stat({ label, value, strong }: { readonly label: string; readonly value: string; readonly strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs font-bold text-muted-foreground">{label}</dt>
      <dd className={cn("text-base tabular-nums", strong && "font-bold text-error-text")}>{value}</dd>
    </div>
  )
}
