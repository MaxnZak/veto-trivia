import type { Attempt, Card, GameState, Locale } from "@vet-rounds/domain"
import { attemptOutcome, triesFor } from "@vet-rounds/engine"
import { barFor, judgePick, NEAR_RATIO, score, type ScoreIndex } from "@vet-rounds/judge"
import { Check, Mic, Square, X } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"
import { cn } from "cn"
import type { Act } from "../act"
import { useLabels } from "../labels"
import { useSpeech, type MicState } from "../speech"
import { localeOf } from "../view"

const CAUSE: Partial<Record<MicState, MessageKey>> = {
  unsupported: "voice.unsupported",
  denied: "voice.denied",
  noDevice: "voice.noDevice",
  network: "voice.network",
  failed: "voice.failed",
}

/** The language listened to and judged in: the card's as shown, unless the rules impose one (SPEC REP-29). */
const listeningLanguage = (state: GameState, card: Card, screen: Locale): Locale => {
  if (state.rules.voiceLanguage !== "auto") return state.rules.voiceLanguage
  return localeOf(card, screen) === card.locales.en ? "en" : screen
}

/**
 * Under the "say it out loud" rule, the person answering speaks or types, and
 * the oral judge scores it (SPEC REP-20..25): two tries on an open card, one on
 * a card with options. The table keeps its own verdict buttons beside this, so
 * a microphone that hears badly is never a dead end (SPEC REP-26, REP-28).
 */
export function VoiceAnswer({ state, card, act, index }: { readonly state: GameState; readonly card: Card; readonly act: Act; readonly index: ScoreIndex }) {
  const { locale } = useI18n()
  const stealing = state.phase === "stealAnswer"
  const attempts = (stealing ? state.turn.steal?.attempts : state.turn.attempts) ?? []
  const tries = state.turn.card ? triesFor(state.turn.card) : 1
  const lang = listeningLanguage(state, card, locale)
  const view = localeOf(card, lang)
  const judgedIn: Locale = view === card.locales.en ? "en" : lang
  const closed = view.type !== "open" && view.choices !== null
  const need = barFor(card.difficulty)

  const grade = (text: string) => {
    const heard = text.trim()
    if (!heard || attempts.length >= tries) return
    if (closed) {
      const pick = judgePick(heard, view, { index, lang: judgedIn })
      act({ type: "recordAttempt", pass: pick.pass, choice: pick.choice >= 0 ? pick.choice : null, heard })
    } else {
      const result = score(heard, { question: view.prompt, answer: view.answer, accept: view.accept }, { index, need, lang: judgedIn })
      act({ type: "recordAttempt", pass: result.pass, choice: null, heard, score: result.score, need: result.need })
    }
  }

  const outcome = attemptOutcome(state)
  if (state.turn.answerShown || (outcome !== null && outcome !== "retry")) return null
  // A fresh panel for each try: the microphone and the field start empty (SPEC REP-30).
  return <VoiceTry key={attempts.length} lang={lang} closed={closed} trueFalse={view.type === "true_false"} attempt={attempts.length + 1} tries={tries} need={need} onGrade={grade} />
}

function VoiceTry({ lang, closed, trueFalse, attempt, tries, need, onGrade }: { readonly lang: Locale; readonly closed: boolean; readonly trueFalse: boolean; readonly attempt: number; readonly tries: number; readonly need: number; readonly onGrade: (text: string) => void }) {
  const { t } = useI18n()
  const mic = useSpeech(lang, onGrade)
  const [typed, setTyped] = useState("")
  const listening = mic.state === "listening"
  const cause = CAUSE[mic.state]

  return (
    <section className="flex w-full max-w-[560px] flex-col gap-2" aria-label={t("voice.panel")}>
      <p className="flex flex-wrap items-baseline gap-x-3 text-sm font-semibold text-muted-foreground">
        <span>{closed ? t(trueFalse ? "voice.oneTryTF" : "voice.oneTryPick") : `${t("voice.try", { n: attempt, max: tries })} · ${t("voice.bar", { need: Math.round(need * 100) })}`}</span>
        <span aria-live="polite" className={cn("min-w-0 flex-1", mic.heard && "text-base font-bold text-foreground")}>
          {mic.heard ? `« ${mic.heard} »` : listening ? t("voice.listening") : ""}
        </span>
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          onGrade(typed)
        }}
      >
        {/* The privacy note rides on the microphone itself (SPEC REP-31); it is also shown when the rule is chosen. */}
        {listening ? (
          <Button type="button" className="shrink-0" onClick={mic.stop}>
            <Square />
            {t("voice.done")}
          </Button>
        ) : (
          <Button type="button" variant="secondary" className="shrink-0" onClick={mic.start} disabled={mic.state === "unsupported"} title={t("voice.privacy")}>
            <Mic />
            {t("voice.speak")}
          </Button>
        )}
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("voice.typeLabel")} aria-label={t("voice.typeLabel")} autoComplete="off" />
        <Button type="submit" variant="outline" className="shrink-0" disabled={!typed.trim()}>
          {t("voice.score")}
        </Button>
      </form>
      {cause && (
        <p role="alert" className="text-sm font-semibold text-error-text">
          {t(cause)}
        </p>
      )}
    </section>
  )
}

/** The judge's score against the colour's bar: a thin track, the bar marked on it (SPEC REP-22). */
export function ScoreMeter({ score: value, need }: { readonly score: number; readonly need: number }) {
  const pass = value >= need
  const near = !pass && value >= need * NEAR_RATIO
  return (
    <span aria-hidden="true" className="relative inline-block h-2 w-40 rounded-full bg-muted [.light_&]:bg-border">
      <span className={cn("absolute inset-y-0 left-0 rounded-full", pass ? "bg-success" : near ? "bg-brass" : "bg-card-red")} style={{ width: `${Math.round(Math.min(1, value) * 100)}%` }} />
      <span className="absolute -inset-y-1 w-0.5 rounded-full bg-foreground" style={{ left: `${Math.round(need * 100)}%` }} />
    </span>
  )
}

/** How a scored answer reads: the answer, near it, or off (SPEC REP-22, REP-23). */
export const verdictKey = (a: Attempt): MessageKey => {
  if (a.pass) return "voice.right"
  if (a.score !== undefined && a.need !== undefined && a.score >= a.need * NEAR_RATIO) return "voice.near"
  return "voice.off"
}

/**
 * At the end of the turn, what was heard or typed, with its score, so the
 * table can talk it over (SPEC REP-27).
 */
export function VoiceRecap({ state }: { readonly state: GameState }) {
  const { t } = useI18n()
  const labels = useLabels()
  const turn = state.turn
  const lines = [
    ...turn.attempts.map((a) => ({ who: turn.holderId, a })),
    ...(turn.steal?.attempts ?? []).map((a) => ({ who: turn.steal?.stealerId ?? turn.holderId, a })),
  ].filter(({ a }) => a.heard !== undefined)
  if (lines.length === 0) return null
  return (
    <section className="flex w-full max-w-[560px] flex-col gap-2" aria-label={t("voice.recap")}>
      <h3 className="font-sans text-sm font-bold text-muted-foreground">{t("voice.recap")}</h3>
      <ul className="flex flex-col gap-2">
        {lines.map(({ who, a }, i) => (
          <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {a.pass ? <Check aria-label={t("voice.right")} className="size-5 text-[#9fe3b8] [.light_&]:text-success" /> : <X aria-label={t("voice.off")} className="size-5 text-[#ff8a8f] [.light_&]:text-card-red" />}
            <span className="font-bold">{labels.player(state.players, who)}</span>
            <span>« {a.heard || t("voice.nothing")} »</span>
            {a.score !== undefined && a.need !== undefined && <span className="text-sm text-muted-foreground tabular-nums">{t("voice.scoreLine", { score: Math.round(a.score * 100), need: Math.round(a.need * 100) })}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}
