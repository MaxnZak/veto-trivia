import type { Card, CardLocale, GameState } from "@vet-rounds/domain"
import { attemptOutcome, stealAhead } from "@vet-rounds/engine"
import { judgeTap, type ScoreIndex } from "@vet-rounds/judge"
import { Check, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { FixCard } from "@/admin/components/fix-card"
import { CardImage } from "@/components/game/card-image"
import { CardBack, PlayingCard } from "@/components/game/playing-card"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"
import { ReportCard } from "@/reports/report-card"
import { cn } from "cn"
import type { Act } from "../act"
import { useLabels } from "../labels"
import { useKeys } from "../use-keys"
import { localeOf } from "../view"
import { DiceTray } from "./dice-tray"
import { spotlightId } from "./sidebar"
import { useFitText } from "../use-fit-text"
import { ScoreMeter, verdictKey, VoiceAnswer } from "./voice-answer"

/** How long a verdict stays on screen before it is booked (SPEC REP-04). */
const AUTO_JUDGE_MS = { pass: 1500, fail: 2600 } as const

/**
 * The playing card on the table: as tall as the screen allows on a computer,
 * the full width on a phone, always 5:7. Its content scrolls inside if a
 * question is very long. The bottom margin keeps what follows out of its
 * shadow, which falls about 40 px below the card. One size in every phase,
 * pack and shuffle included, so the card never changes size on the table; on
 * a phone it is the full width and the commands sit in PHONE_BAR.
 */
export const GAME_CARD = "mb-6 w-full max-w-[520px] lg:h-[min(680px,calc(100dvh-364px))] lg:w-auto lg:max-w-none"

/** The same card under the "say it out loud" rule: a little shorter on a wide screen, so the microphone stays on screen. */
export const GAME_CARD_VOICE = "mb-6 w-full max-w-[520px] lg:h-[min(640px,calc(100dvh-464px))] lg:w-auto lg:max-w-none"

/** On a phone, the commands under the card (throw, draw, verdicts, next) stay at the bottom of the screen, over the felt; on a wide screen they are a plain row. */
export const PHONE_BAR =
  "flex w-full flex-col items-center gap-3 max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:-mx-6 max-lg:w-[calc(100%+48px)] max-lg:border-t max-lg:bg-background/95 max-lg:px-4 max-lg:pt-3 max-lg:pb-[max(12px,env(safe-area-inset-bottom))] max-lg:backdrop-blur-sm"


/** The answer, with its explanation, printed on the card once revealed (SPEC JEU-07). */
export function AnswerBlock({ card, missed }: { readonly card: Card; readonly missed?: boolean | undefined }) {
  const { t, locale } = useI18n()
  const view = localeOf(card, locale)
  return (
    <div role="region" aria-label={t("game.answer")} className={cn("rounded-2xl border-2 bg-ivory-raised px-5 py-4", missed ? "border-card-red" : "border-success")}>
      <div className="text-sm font-semibold text-muted-foreground">{t("game.answer")}</div>
      <p className="font-bold">{view.answer}</p>
      {view.explanation && <p className="mt-1.5 text-sm text-muted-foreground">{view.explanation}</p>}
    </div>
  )
}

/**
 * What can be done about a revealed card, on the table below it: report it
 * (signed-in players) or fix it (administrators). Keyed by card, so a new card
 * starts with the report closed.
 */
export function CardActions({ card }: { readonly card: Card }) {
  const { locale } = useI18n()
  // The language actually on screen: a stale translation shows the English.
  const shownIn = localeOf(card, locale) === card.locales.en ? "en" : locale
  return (
    <div className="flex flex-wrap items-start justify-center gap-4">
      <ReportCard key={card.id} cardId={card.id} lang={shownIn} />
      <FixCard cardId={card.id} />
    </div>
  )
}

export type OptionState = "idle" | "right" | "wrong" | "dim"

/** One option on the card: its letter in a felt circle; green when right, red when the wrong one was tapped. */
export function OptionButton({ index, label, state, disabled, onClick, pressed }: { readonly index: number; readonly label: string; readonly state: OptionState; readonly disabled?: boolean; readonly onClick?: () => void; readonly pressed?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl border-2 py-1.5 pr-4 pl-1.5 text-left transition-[border-color,background-color,opacity] duration-150 ease-ui disabled:cursor-default",
        state === "right" && "border-success bg-success text-white",
        state === "wrong" && "border-card-red bg-card-red text-white",
        state === "dim" && "border-[#d6cdb2] bg-ivory-raised opacity-50",
        state === "idle" && "border-[#d6cdb2] bg-ivory-raised text-ink enabled:hover:border-felt",
      )}
    >
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-felt font-display text-lg text-ivory">
        {"ABCDE"[index]}
      </span>
      <span className="flex-1 text-xl leading-tight font-bold">{label}</span>
      {state === "right" && <Check className="size-6 shrink-0" />}
      {state === "wrong" && <X className="size-6 shrink-0" />}
    </button>
  )
}

/** The options as printed on a card, with their state for a given choice. */
export function OptionList({ view, picked, revealed, onTap, disabled }: { readonly view: CardLocale; readonly picked: { readonly choice: number | null; readonly pass: boolean } | undefined; readonly revealed: boolean; readonly onTap?: (i: number) => void; readonly disabled: boolean }) {
  const { t } = useI18n()
  if (!view.choices) return null
  const label = (choice: string, i: number) => (view.type === "true_false" ? t(i === 0 ? "game.true" : "game.false") : choice)
  return (
    <div className={cn("flex gap-2", view.type === "true_false" ? "flex-row" : "flex-col")} role="group" aria-label={t("game.options")}>
      {view.choices.map((choice, i) => {
        const isPicked = picked?.choice === i
        const state: OptionState = isPicked ? (picked.pass ? "right" : "wrong") : revealed && i === view.correctIndex ? "right" : picked || revealed ? "dim" : "idle"
        return <OptionButton key={`${i}-${choice}`} index={i} label={label(choice, i)} state={state} pressed={isPicked} disabled={disabled} {...(onTap ? { onClick: () => onTap(i) } : {})} />
      })}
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
    <span className={cn("font-display text-[2rem] leading-none tabular-nums", left <= 10 ? "text-[#ff8a8f] [.light_&]:text-card-red" : "text-heading")} role="timer" aria-live="off">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
    </span>
  )
}

/**
 * Above the card: who is playing it and in what context (bonus, streak, steal).
 * The same strip, at the same height, sits above the face-down card and above
 * the question, so the card does not move when it is turned over.
 */
export function TurnStrip({ state, children }: { readonly state: GameState; readonly children?: React.ReactNode }) {
  const { t } = useI18n()
  const labels = useLabels()
  const turn = state.turn
  const stealing = state.phase === "stealAnswer"
  return (
    <div className="flex min-h-8 w-full max-w-[560px] flex-wrap items-center gap-x-3 gap-y-2 text-[15px]">
      <span>
        <b>{labels.player(state.players, spotlightId(state))}</b>
      </span>
      {turn.isBonus && <Tag>{t("game.bonus")}</Tag>}
      {!turn.isBonus && turn.streak > 1 && !stealing && <Tag>{t("game.streak", { n: turn.streak, limit: state.rules.streakLimit })}</Tag>}
      {stealing && <Tag>{t("game.steal")}</Tag>}
      <span className="flex-1" />
      {children}
    </div>
  )
}

/**
 * The card being answered, by the holder ("question") or a stealer ("stealAnswer").
 * Cards with options are tapped on the card: the game knows the right one and
 * books it after a short delay, while the table can still overrule (SPEC
 * REP-01..05, REP-26). Open cards are judged by the table before the answer is
 * shown (SPEC REP-10..13). Commands are on the table, below the card.
 *
 * `flip`: the card was drawn just now, on this screen. It is the face-down
 * card of the previous view turning over: it starts covered by its back and
 * swaps it for its face when edge-on (the motion is in styles.css). The card
 * answers taps and keys from the first instant.
 */
export function QuestionPanel({ state, card, act, index, flip = false }: { readonly state: GameState; readonly card: Card; readonly act: Act; readonly index: ScoreIndex; readonly flip?: boolean }) {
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

  // A verdict books itself after a pause, unless the table overrules first.
  // A first miss on an open card spoken aloud leaves a second try instead (SPEC REP-22).
  const outcome = attemptOutcome(state)
  useEffect(() => {
    if (!last || outcome === "retry") return
    const id = setTimeout(() => act({ type: "judge", correct: last.pass }), last.pass ? AUTO_JUDGE_MS.pass : AUTO_JUDGE_MS.fail)
    return () => clearTimeout(id)
  }, [last, outcome, act])

  const tap = (index: number) => {
    if (!closed || !view.choices || index >= view.choices.length || attempts.length > 0 || turn.answerShown) return
    const result = judgeTap(index, view)
    act({ type: "recordAttempt", pass: result.pass, choice: index })
  }
  useKeys({ option: tap })

  // On a phone the question shrinks to fit the card with its options (SPEC TRV-21).
  const box = useRef<HTMLDivElement>(null)
  const prompt = useRef<HTMLHeadingElement>(null)
  useFitText(box, prompt, [card.id, locale, turn.answerShown, stealing])

  const discipline = turn.discipline ?? card.category
  const difficulty = turn.difficulty ?? card.difficulty

  return (
    <section className="flex w-full flex-col items-center gap-4" aria-label={t("game.question")}>
      <TurnStrip state={state}>
        {state.rules.timerSeconds > 0 && <Countdown key={`${card.id}|${who}|${turn.escapesUsed}`} seconds={state.rules.timerSeconds} running={!turn.answerShown && attempts.length === 0} />}
      </TurnStrip>

      <PlayingCard discipline={discipline} difficulty={difficulty} className={cn(state.rules.voiceAnswers ? GAME_CARD_VOICE : GAME_CARD, flip && "card-flip")}>
        {flip && <CardBack className="card-flip-back pointer-events-none absolute inset-0 z-10 hidden aspect-auto rotate-0 shadow-none motion-safe:grid" />}
        <div ref={box} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          {stealing && holder && <p className="text-[15px]">{t("game.stealIntro", { holder: holder.name, stealer: labels.player(state.players, who) })}</p>}
          <h2 ref={prompt} className={cn("leading-tight text-heading", turn.answerShown ? "text-[1.625rem]" : "text-[clamp(1.5rem,2.4vw,2.125rem)]")}>{view.prompt}</h2>
          <CardImage path={card.image} />
          <span className="flex-1" />
          {closed && <OptionList view={view} picked={last} revealed={turn.answerShown} onTap={tap} disabled={attempts.length > 0 || turn.answerShown} />}
          {turn.answerShown && <AnswerBlock card={card} />}
        </div>
      </PlayingCard>

      {last && (
        <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
          <p className="flex flex-wrap items-center justify-center gap-x-2 font-bold">
            {last.pass ? <Check className="size-6 text-[#9fe3b8] [.light_&]:text-success" /> : <X className="size-6 text-[#ff8a8f] [.light_&]:text-card-red" />}
            {closed ? (last.pass ? t("game.pickRight") : last.choice === null ? t("game.pickNone") : t("game.pickWrong")) : t(verdictKey(last))}
            <span className="font-normal text-muted-foreground">{last.pass ? t("game.booking") : outcome === "retry" ? t("voice.again") : stealAhead(state) && !stealing ? t("game.upForGrabsNext") : t("game.aMiss")}</span>
          </p>
          {last.heard !== undefined && <p className="text-muted-foreground">« {last.heard} »</p>}
          {last.score !== undefined && last.need !== undefined && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground tabular-nums">
              <ScoreMeter score={last.score} need={last.need} />
              {t("voice.scoreLine", { score: Math.round(last.score * 100), need: Math.round(last.need * 100) })}
            </p>
          )}
        </div>
      )}
      {state.rules.voiceAnswers && <VoiceAnswer state={state} card={card} act={act} index={index} />}
      <div className={PHONE_BAR}>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {/* The table's verdict; after a tap it is the overrule (SPEC REP-26). */}
        {(!closed || last || turn.answerShown) &&
          (last ? (
            <Button size="sm" variant="outline" onClick={() => act({ type: "judge", correct: true })}>
              {t("game.overruleRight")}
            </Button>
          ) : (
            <Button variant="success" onClick={() => act({ type: "judge", correct: true })}>
              <Check />
              {t("game.gotIt")}
            </Button>
          ))}
        <Button size={last ? "sm" : "default"} variant="secondary" onClick={() => act({ type: "judge", correct: false })}>
          {last ? t("game.overruleWrong") : turn.answerShown || closed ? t("game.missedIt") : t("game.dontKnow")}
        </Button>
        {!stealing && untouched && (
          <Button variant="ghost" onClick={() => act({ type: "showAnswer" })} title={state.rules.stealOnMiss ? t("game.showAnswerHint") : undefined}>
            {t("game.showAnswer")}
          </Button>
        )}
      </div>
      {turn.helperId && !stealing && <p className="text-sm text-muted-foreground">{t("game.monkeyOn", { helper: labels.player(state.players, turn.helperId) })}</p>}
      {/* A phone has no side tray: the Monkey and the Escape travel in the bar. */}
      <DiceTray compact state={state} act={act} className="lg:hidden" />
      </div>
      {turn.answerShown && <CardActions card={card} />}
    </section>
  )
}

/** A brass context tag: streak, steal, bonus. */
export function Tag({ children }: { readonly children: React.ReactNode }) {
  return <span className="inline-flex h-8 items-center rounded-lg bg-brass px-3 text-sm font-bold text-ink">{children}</span>
}
