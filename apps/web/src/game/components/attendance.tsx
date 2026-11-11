import type { GameState } from "@vet-rounds/domain"
import { hoursOf } from "@vet-rounds/cpd"
import { useState } from "react"
import { Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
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
    <div className="flex justify-center">
      <Card className="w-full max-w-[860px] -rotate-[0.3deg] gap-4">
        <p className="text-sm font-semibold text-muted-foreground">{t("attendance.kicker")}</p>
        <h2 className="text-[2.5rem]">{t("attendance.title")}</h2>
        <p>
          {t("attendance.facts", { activity: labels.challengeName(state.challenge), date: f.date(state.session.startedAt), mins: minutes, id: state.session.id })}
          {" · "}
          {f.hours(hoursOf(end - state.session.startedAt))}
        </p>
        <p className="text-muted-foreground">{t("attendance.lead")}</p>

        <ul className="flex flex-col gap-3">
          {state.players.map((p) => {
            const at = confirmations[p.id]
            const on = at !== undefined
            return (
              <li key={p.id}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => toggle(p.id)}
                  className={cn(
                    "flex min-h-[72px] w-full cursor-pointer items-center gap-4 rounded-2xl border-2 py-2 pr-5 pl-2 text-left transition-[border-color,background-color] duration-150 ease-ui",
                    on ? "border-success bg-[#e6f4ea]" : "border-[#d6cdb2] bg-ivory-raised hover:border-felt",
                  )}
                >
                  <span aria-hidden="true" className={cn("grid size-12 shrink-0 place-items-center rounded-full font-display text-xl text-ivory", on ? "bg-success" : "bg-felt")}>
                    {on ? <Check className="size-6" /> : p.name.slice(0, 1)}
                  </span>
                  <span className="flex flex-1 flex-col">
                    <span className="text-[22px] leading-tight font-bold">{p.name}</span>
                    <span className="text-sm text-muted-foreground">{t("attendance.questions", { n: p.history.length })}</span>
                  </span>
                  <span className="text-sm font-bold">{on ? `${t("attendance.tookPart")} · ${f.time(at)}` : t("attendance.tapToConfirm")}</span>
                </button>
              </li>
            )
          })}
        </ul>

        <p className="text-sm text-muted-foreground">{t("attendance.unconfirmedNote")}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={() => onCreate(confirmations)}>
            {t("attendance.create", { n: confirmed, all: state.players.length })}
          </Button>
          <Button variant="ghost" onClick={onSkip}>
            {t("attendance.skip")}
          </Button>
        </div>
      </Card>
    </div>
  )
}
