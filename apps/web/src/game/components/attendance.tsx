import type { GameState } from "@vet-rounds/domain"
import { hoursOf } from "@vet-rounds/cpd"
import { useState } from "react"
import { Check } from "lucide-react"
import { Button, FULL_ON_PHONE } from "@/components/ui/button"
import { useCompact } from "../use-compact"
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

  const compact = useCompact()
  const actions = (
    <>
      <Button size="lg" className={FULL_ON_PHONE} onClick={() => onCreate(confirmations)}>
        {t("attendance.create", { n: confirmed, all: state.players.length })}
      </Button>
      <Button variant="ghost" className="max-sm:min-h-11" onClick={onSkip}>
        {t("attendance.skip")}
      </Button>
    </>
  )
  return (
    <div className="flex justify-center">
      <Card className="w-full max-w-[860px] -rotate-[0.3deg] gap-4 max-sm:-mx-2 max-sm:w-[calc(100%+16px)] max-sm:p-6">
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
            const status = on ? `${t("attendance.tookPart")} · ${f.time(at)}` : t("attendance.tapToConfirm")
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
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[22px] leading-tight font-bold max-sm:text-xl">{p.name}</span>
                    <span className="text-sm text-muted-foreground">{p.history.length === 1 ? t("attendance.questionsOne") : t("attendance.questions", { n: p.history.length })}</span>
                    {/* On a phone what to do goes under the name, which keeps its line. */}
                    <span className="text-sm font-bold text-heading sm:hidden">{status}</span>
                  </span>
                  <span className="text-sm font-bold max-sm:hidden">{status}</span>
                  <span aria-hidden="true" className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2 sm:hidden", on ? "border-success bg-success text-white" : "border-current opacity-55")}>
                    {on && <Check className="size-4" />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <p className="text-sm text-muted-foreground">{t("attendance.unconfirmedNote")}</p>
        {/* On a phone the button stays at the bottom of the screen, under the list of names; the room it takes is kept here. */}
        {compact ? <div className="h-28" /> : <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </Card>
      {compact && <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col items-stretch gap-2 border-t bg-background px-4 pt-3 pb-[max(24px,calc(env(safe-area-inset-bottom)+12px))]">{actions}</div>}
    </div>
  )
}
