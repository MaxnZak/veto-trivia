import type { GameState } from "@vet-rounds/domain"
import { hoursOf } from "@vet-rounds/cpd"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { useCpdFormat } from "@/cpd/format"
import { useI18n } from "@/i18n"
import { cn } from "cn"
import { useLabels } from "../labels"

/** playerId → when that person confirmed they took part. */
export type Confirmations = Readonly<Record<string, number>>

/**
 * Before the records are made, each person taps their own name to say they
 * took part (SPEC CPD-10..14). Nobody is dropped: an unconfirmed person still
 * gets a record, marked as such.
 */
export function Attendance({ state, onCreate, onSkip }: { readonly state: GameState; readonly onCreate: (confirmations: Confirmations) => void; readonly onSkip: () => void }) {
  const { t } = useI18n()
  const labels = useLabels()
  const f = useCpdFormat()
  const [confirmations, setConfirmations] = useState<Confirmations>({})
  const toggle = (id: string) =>
    setConfirmations(({ [id]: was, ...rest }) => (was === undefined ? { ...rest, [id]: Date.now() } : rest))
  const confirmed = Object.keys(confirmations).length
  // The records are made once the game has ended, so its end time is fixed.
  const end = state.session.endedAt ?? state.session.startedAt
  const minutes = Math.round(Math.max(0, end - state.session.startedAt) / 60_000)

  return (
    <section className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("attendance.kicker")}</p>
      <h2 className="text-2xl font-semibold">{t("attendance.title")}</h2>
      <p className="text-sm">
        {t("attendance.facts", { activity: labels.challengeName(state.challenge), date: f.date(state.session.startedAt), mins: minutes, id: state.session.id })}
        {" · "}
        {f.hours(hoursOf(end - state.session.startedAt))}
      </p>
      <p className="text-sm text-muted-foreground">{t("attendance.lead")}</p>

      <ul className="flex flex-col gap-2">
        {state.players.map((p) => {
          const at = confirmations[p.id]
          return (
            <li key={p.id}>
              <button
                type="button"
                role="switch"
                aria-checked={at !== undefined}
                onClick={() => toggle(p.id)}
                className={cn("flex w-full items-center justify-between gap-3 rounded-md border px-4 py-3 text-left", at !== undefined && "border-primary bg-primary/5")}
              >
                <span>
                  <span className="block font-medium">{p.name}</span>
                  <span className="text-xs text-muted-foreground">{t("attendance.questions", { n: p.history.length })}</span>
                </span>
                <span className="text-sm">{at !== undefined ? `✓ ${t("attendance.tookPart")} · ${f.time(at)}` : t("attendance.tapToConfirm")}</span>
              </button>
            </li>
          )
        })}
      </ul>

      <p className="text-xs text-muted-foreground">{t("attendance.unconfirmedNote")}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => onCreate(confirmations)}>{t("attendance.create", { n: confirmed, all: state.players.length })}</Button>
        <Button variant="ghost" onClick={onSkip}>
          {t("attendance.skip")}
        </Button>
      </div>
    </section>
  )
}
