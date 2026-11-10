import type { Card, GameState } from "@vet-rounds/domain"
import { stealAhead } from "@vet-rounds/engine"
import { judgeTap } from "@vet-rounds/judge"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"
import { cn } from "cn"
import { FixCard } from "@/admin/components/fix-card"
import { ReportCard } from "@/reports/report-card"
import { useLabels } from "../labels"
import type { Act } from "../act"
import { localeOf } from "../view"
import { useKeys } from "../use-keys"
import { spotlightId } from "./sidebar"

/** How long a verdict stays on screen before it is booked (SPEC REP-04). */
const AUTO_JUDGE_MS = { pass: 1500, fail: 2600 } as const

/** The answer, with its explanation, shown to everyone (SPEC JEU-07). */
export function AnswerBlock({ card }: { readonly card: Card }) {
  const { t, locale } = useI18n()
  const view = localeOf(card, locale)
  // The language actually on screen: a stale translation shows the English.
  const shownIn = view === card.locales.en ? "en" : locale
  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-md bg-muted p-4" role="region" aria-label={t("game.answer")}>
        <div className="text-xs font-medium uppercase text-muted-foreground">{t("game.answer")}</div>
        <p className="mt-1">{view.answer}</p>
        {view.explanation && <p className="mt-2 text-sm text-muted-foreground">{view.explanation}</p>}
      </div>
      {/* Keyed by card: a new card starts with the panel closed. */}
      <div className="flex flex-wrap gap-4">
        <ReportCard key={card.id} cardId={card.id} lang={shownIn} />
        <FixCard cardId={card.id} />
      </div>
    </div>
  )
}

/** Countdown for the person answering (SPEC JEU-50..52). Keyed by card and person, so re-renders never reset it. */
function Countdown({ seconds, running }: { readonly seconds: number; readonly running: boolean }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    if (!running || left <= 0) return
    const id = setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => clearTimeout(id)
  }, [left, running])
  return (
    <span className={cn("tabular-nums", left <= 10 && "font-semibold text-destructive")} role="timer" aria-live="off">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
    </span>
  )
}

/**
 * The card being answered, by the holder ("question") or a stealer ("stealAnswer").
 * Cards with options are tapped: the game knows the right one and books it after a
 * short delay, while the table can still overrule (SPEC REP-01..05, REP-26). Open
 * cards are judged by the table before the answer is shown (SPEC REP-10..13).
 */
export function QuestionPanel({ state, card, act }: { readonly state: GameState; readonly card: Card; readonly act: Act }) {
  const { t, locale } = useI18n()
  const labels = useLabels()
  const view = localeOf(card, locale)
  const turn = state.turn
  const stealing = state.phase === "stealAnswer"
  const who = spotlightId(state)
  const holder = state.players.find((p) => p.id === turn.holderId)
  const attempts = stealing ? (turn.steal?.attempts ?? []) : turn.attempts
  const last = attempts.at(-1)
  const closed = view.type !== "open" && view.choices !== null
  const untouched = !turn.answerShown && attempts.length === 0

  // A tapped verdict books itself after a pause, unless the table overrules first.
  useEffect(() => {
    if (!last) return
    const id = setTimeout(() => act({ type: "judge", correct: last.pass }), last.pass ? AUTO_JUDGE_MS.pass : AUTO_JUDGE_MS.fail)
    return () => clearTimeout(id)
  }, [last, act])

  const tap = (index: number) => {
    if (!closed || !view.choices || index >= view.choices.length || attempts.length > 0 || turn.answerShown) return
    const result = judgeTap(index, view)
    act({ type: "recordAttempt", pass: result.pass, choice: index })
  }
  useKeys({ option: tap })

  const choiceLabel = (choice: string, index: number) => (view.type === "true_false" ? t(index === 0 ? "game.true" : "game.false") : choice)

  return (
    <section className="flex flex-col gap-4" aria-label={t("game.question")}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded border px-2 py-0.5">{labels.discipline(turn.discipline ?? card.category)}</span>
        <span className="rounded border px-2 py-0.5">{labels.difficulty(turn.difficulty ?? card.difficulty)}</span>
        <span className="rounded border px-2 py-0.5">{labels.player(state.players, who)}</span>
        {turn.isBonus && <span className="rounded border px-2 py-0.5">{t("game.bonus")}</span>}
        {!turn.isBonus && turn.streak > 1 && !stealing && <span className="rounded border px-2 py-0.5">{t("game.streak", { n: turn.streak, limit: state.rules.streakLimit })}</span>}
        {stealing && <span className="rounded border px-2 py-0.5">{t("game.steal")}</span>}
        {state.rules.timerSeconds > 0 && (
          <span className="ml-auto">
            <Countdown key={`${card.id}|${who}|${turn.escapesUsed}`} seconds={state.rules.timerSeconds} running={!turn.answerShown && attempts.length === 0} />
          </span>
        )}
      </div>

      {stealing && holder && <p className="text-sm">{t("game.stealIntro", { holder: holder.name, stealer: labels.player(state.players, who) })}</p>}
      <h2 className="text-2xl font-semibold">{view.prompt}</h2>

      {closed && view.choices && (
        <div className="flex flex-col gap-2" role="group" aria-label={t("game.options")}>
          {view.choices.map((choice, i) => {
            const picked = last?.choice === i
            const showRight = turn.answerShown && i === view.correctIndex
            return (
              <Button
                key={choice}
                variant={picked || showRight ? "default" : "outline"}
                className={cn("h-auto justify-start whitespace-normal py-3 text-left", picked && !last?.pass && "bg-destructive text-white")}
                disabled={attempts.length > 0 || turn.answerShown}
                aria-pressed={picked}
                onClick={() => tap(i)}
              >
                <span className="mr-2 font-mono">{view.type === "true_false" ? "" : `${"ABCDE"[i]}.`}</span>
                {choiceLabel(choice, i)}
              </Button>
            )
          })}
        </div>
      )}

      {last && (
        <p role="status" className="font-medium">
          {last.pass ? t("game.pickRight") : last.choice === null ? t("game.pickNone") : t("game.pickWrong")}{" "}
          <span className="font-normal text-muted-foreground">{last.pass ? t("game.booking") : stealAhead(state) && !stealing ? t("game.upForGrabsNext") : t("game.aMiss")}</span>
        </p>
      )}

      {turn.answerShown && <AnswerBlock card={card} />}

      <div className="flex flex-wrap gap-2">
        {/* The table's verdict; after a tap it is the overrule (SPEC REP-26). */}
        {(!closed || last || turn.answerShown) && (
          <Button onClick={() => act({ type: "judge", correct: true })}>{last ? t("game.overruleRight") : t("game.gotIt")}</Button>
        )}
        <Button variant="secondary" onClick={() => act({ type: "judge", correct: false })}>
          {last ? t("game.overruleWrong") : turn.answerShown || closed ? t("game.missedIt") : t("game.dontKnow")}
        </Button>
        {!stealing && untouched && (
          <Button variant="ghost" onClick={() => act({ type: "showAnswer" })} title={state.rules.stealOnMiss ? t("game.showAnswerHint") : undefined}>
            {t("game.showAnswer")}
          </Button>
        )}
        {!stealing && untouched && holder && holder.monkeys > 0 && !turn.monkeyUsed && state.players.length > 1 && (
          <Button variant="outline" onClick={() => act({ type: "callMonkey" })}>
            {t("game.monkey", { n: holder.monkeys })}
          </Button>
        )}
        {!stealing && untouched && holder && holder.escapes > 0 && (
          <Button variant="outline" onClick={() => act({ type: "escape" })}>
            {t("game.escape", { n: holder.escapes })}
          </Button>
        )}
      </div>
      {turn.helperId && !stealing && <p className="text-sm text-muted-foreground">{t("game.monkeyOn", { helper: labels.player(state.players, turn.helperId) })}</p>}
    </section>
  )
}
