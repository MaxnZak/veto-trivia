import { buildSession } from "@vet-rounds/cpd"
import type { GameState } from "@vet-rounds/domain"
import { startGame, tallies } from "@vet-rounds/engine"
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router"
import { useCallback, useEffect, useRef, useState } from "react"
import { Button, FULL_ON_PHONE } from "@/components/ui/button"
import { cpdStore, useCpdCopy } from "@/cpd/store"
import { requestSync } from "@/cpd/sync"
import type { Act } from "@/game/act"
import { Attendance, type Confirmations } from "@/game/components/attendance"
import { Flag, Info } from "lucide-react"
import { Banner } from "@/components/ui/banner"
import { Card as Sheet } from "@/components/ui/card"
import { Board } from "@/game/components/board"
import { Confetti } from "@/game/components/confetti"
import { DiceTray } from "@/game/components/dice-tray"
import { PhoneTable } from "@/game/components/phone-table"
import { TurnStrip } from "@/game/components/question"
import { SoundToggle } from "@/game/components/sound-toggle"
import { cuesFor } from "@/game/cues"
import { fetchDice, throwStyle } from "@/game/dice-loader"
import { playSound } from "@/game/sound"
import { planAhead, ROW, TRAY } from "@/game/throw"
import { isCompact, useCompact } from "@/game/use-compact"
import { useLabels } from "@/game/labels"
import { ChallengeProgress, PlayersRail, TableTalk } from "@/game/components/sidebar"
import { useCards } from "@/game/cards"
import { gameStore, useSavedGame } from "@/game/store"
import { localeOf } from "@/game/view"
import { useConfirm } from "@/components/confirm"
import { useI18n } from "@/i18n"
import { useMe } from "@/api/queries"
import { useSession } from "@/lib/auth"
import { countingAccount, requestStatsFlush, statsOutbox } from "@/stats/outbox"

export const Route = createFileRoute("/game")({ component: Game })

/** The shared screen during play (SPEC §4), and the way to the CPD records (§7). */
function Game() {
  const { t, locale } = useI18n()
  const labels = useLabels()
  const saved = useSavedGame()
  const cards = useCards(saved?.source ?? "demo", !!saved)
  const copy = useCpdCopy()
  const navigate = useNavigate()
  const confirm = useConfirm()
  // three.js is on its way while the cards load, so the first throw is already a real one (SPEC TRV-12).
  useEffect(() => void fetchDice(), [])
  // A phone has no tray: its dice are thrown in the middle of the table (PhoneTable), and planned for it.
  const compact = useCompact()
  // The throw of a turn is planned as the turn starts, in quiet moments: the press that throws finds it ready (throw.ts).
  const turn = saved?.state
  useEffect(() => {
    if (turn && throwStyle() !== "still") planAhead(turn, compact ? ROW : TRAY)
  }, [turn, compact])
  const [step, setStep] = useState<"play" | "ending" | "attendance">("play")
  // The table chose to end without records: do not warn them again.
  const [declined, setDeclined] = useState(false)
  // The celebration on screen; a new id replays it (SPEC TRV-12).
  const [party, setParty] = useState<{ readonly id: number; readonly size: "small" | "big" } | null>(null)

  const session = useSession()
  const me = useMe(!!session)
  // Calibration counts signed-in games on the full bank; never the demo, never an admin's (SPEC ADM-15).
  const counter = countingAccount(saved?.source, session?.user.id ?? null, me.data?.isAdmin)

  const act = useCallback<Act>(
    (action) => {
      if (!cards.data) return
      const before = gameStore.get()?.state
      const refused = gameStore.dispatch(action, cards.data.bank)
      if (refused) {
        console.warn(`[game] ${action.type} refused: ${refused}`)
        return
      }
      const after = gameStore.get()?.state
      if (before && after) {
        // Sounds and confetti come from what the engine booked, whoever pressed what (SPEC TRV-11, TRV-12).
        const cues = cuesFor(before, after, action, throwStyle(), isCompact() ? ROW : undefined)
        for (const { cue, delayMs } of cues.sounds) playSound(cue, delayMs)
        const size = cues.confetti
        if (size) setParty((p) => ({ id: (p?.id ?? 0) + 1, size }))
      }
      if (counter && before && after) {
        statsOutbox.record(counter, tallies(before, after, action))
        requestStatsFlush()
      }
    },
    [cards.data, counter],
  )

  if (!saved) return <Navigate to="/setup" />
  if (!cards.data) return <p>{cards.isError ? t("setup.bankUnavailable") : t("common.loading")}</p>

  const { state } = saved
  const { bank, byId } = cards.data
  const over = state.phase === "victory" || state.phase === "ended"
  const demo = saved.source === "demo"
  // Records are only for the full bank, and only once someone has answered (SPEC CPD-05, JEU-93).
  const answered = state.players.some((p) => p.history.length > 0)
  const recorded = copy.sessions.some((s) => s.id === state.session.id)
  const atRisk = !demo && answered && !recorded && !declined

  /** Leaving now would lose the evidence: ask first (SPEC JEU-92). */
  const leave = async (go: () => void) => {
    if (!atRisk || (await confirm({ title: t("game.createRecords"), body: t("game.recordsLost"), confirmLabel: t("game.leaveAnyway"), cancelLabel: t("game.stayForRecords"), destructive: true }))) go()
  }
  const playAgain = () =>
    void leave(() => {
      const result = startGame(saved.setup, { bank, random: Math.random, now: Date.now() })
      if (result.ok) {
        setDeclined(false)
        gameStore.start({ ...saved, state: result.state })
      }
    })
  const changeSetup = () =>
    void leave(() => {
      gameStore.clear()
      void navigate({ to: "/setup", search: demo ? { demo: true } : {} })
    })
  const quit = async () => {
    if (demo || !answered) {
      if (await confirm({ title: t("game.quitConfirm"), confirmLabel: t("game.quit"), cancelLabel: t("game.keepPlaying") })) act({ type: "endGame" })
    } else setStep("ending")
  }

  const createRecords = (confirmations: Confirmations) => {
    const session = buildSession(state, {
      confirmations,
      lang: locale,
      now: Date.now(),
      cardText: (id) => {
        const card = byId.get(id)
        if (!card) return null
        const view = localeOf(card, locale)
        return { question: view.prompt, answer: view.answer }
      },
    })
    cpdStore.add(session)
    requestSync(0)
    void navigate({ to: "/records/$sessionId", params: { sessionId: session.id } })
  }

  const recordsSlot = demo ? (
    <Banner icon={<Info />} className="w-full" actions={<Button size="sm" variant="secondary" asChild><Link to="/">{t("landing.signIn")}</Link></Button>}>
      {t("game.demoNoRecords")}
    </Banner>
  ) : recorded ? (
    <Button asChild>
      <Link to="/records/$sessionId" params={{ sessionId: state.session.id }}>
        {t("game.viewRecords")}
      </Link>
    </Button>
  ) : answered ? (
    <Button size="lg" onClick={() => setStep("attendance")}>
      {t("game.createRecords")}
    </Button>
  ) : null

  if (step === "attendance" && over) {
    return (
      <Attendance
        state={state}
        onCreate={createRecords}
        onSkip={() => {
          setDeclined(true)
          setStep("play")
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {party && <Confetti key={party.id} size={party.size} />}
      {/* One line even on a phone: the round truncates, "End the game" becomes an icon there. */}
      <div className="flex scroll-mt-2 items-center gap-x-3">
        <KeepInView phase={step === "play" ? state.phase : null} />
        <span className="min-w-0 truncate text-[15px] text-muted-foreground">
          {t("game.round", { n: state.round })} · {labels.challengeName(state.challenge)}
          {demo && ` · ${t("game.demoBadge")}`}
        </span>
        <span className="flex-1" />
        <SoundToggle />
        {!over && step === "play" && (
          <Button size="sm" variant="ghost" className="shrink-0 max-sm:size-10 max-sm:px-0" aria-label={t("game.quit")} title={t("game.quit")} onClick={() => void quit()}>
            <Flag className="sm:hidden" />
            <span className="max-sm:hidden">{t("game.quit")}</span>
          </Button>
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[248px_minmax(0,1fr)_328px]">
        {!compact && <DiceTray state={state} act={act} className="hidden lg:flex" />}
        <PhoneTable state={state} className="flex min-w-0 flex-col items-center gap-4">
          {step === "ending" && !over ? (
            <Sheet className="w-full max-w-xl -rotate-[0.4deg] max-sm:p-6" role="dialog" aria-label={t("game.endTitle")}>
              <h2 className="text-[1.75rem]">{t("game.endTitle")}</h2>
              <p>{t("game.endLead")}</p>
              {/* On a phone, one under the other, the main one first. */}
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
                <Button variant="ghost" className={FULL_ON_PHONE} onClick={() => setStep("play")}>
                  {t("game.keepPlaying")}
                </Button>
                <Button
                  variant="outline"
                  className={FULL_ON_PHONE}
                  onClick={() => {
                    setDeclined(true)
                    act({ type: "endGame" })
                    setStep("play")
                  }}
                >
                  {t("game.endWithoutRecords")}
                </Button>
                <Button
                  className={FULL_ON_PHONE}
                  onClick={() => {
                    act({ type: "endGame" })
                    setStep("attendance")
                  }}
                >
                  {t("game.endWithRecords")}
                </Button>
              </div>
            </Sheet>
          ) : (
            <Board state={state} byId={byId} act={act} onPlayAgain={playAgain} onChangeSetup={changeSetup} recordsSlot={over ? recordsSlot : null} />
          )}
          {/* With a card on the table the tokens sit on the line of who plays (board.tsx, question.tsx); otherwise at the top of the table; at the turn's end they are no use. */}
          {!over && !["turnStart", "ready", "question", "stealAnswer", "turnEnd"].includes(state.phase) && (
            // On a phone, the line of who plays with the tokens, where it is when a card is on the table.
            <TurnStrip state={state} className="lg:hidden max-lg:order-first">
              <DiceTray compact state={state} act={act} className="ml-auto" />
            </TurnStrip>
          )}
        </PhoneTable>
        <aside className="flex flex-col gap-4">
          <h2 className="text-[1.375rem]">{t("game.players")}</h2>
          <PlayersRail state={state} />
          <ChallengeProgress state={state} />
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-muted-foreground">{t("game.tableTalk")}</h3>
            <TableTalk state={state} />
          </div>
        </aside>
      </div>
    </div>
  )
}

/** The phases in which a card is on the table (or about to be): on a phone the turn is then one screen tall (PHONE_TURN in question.tsx). */
const CARD_PHASES: ReadonlyArray<GameState["phase"]> = ["turnStart", "ready", "question", "stealAnswer", "turnEnd"]

/**
 * On a phone, a turn with a card fills the screen under the line this sits
 * in (the round, the sound, the flag). As a card comes, that line is brought
 * to the top of the screen, so the card is seen whole, in the middle: the
 * header and any banner go up out of the way. Something that appears above
 * it later (a banner) does not push the card down. Elsewhere it does nothing.
 */
function KeepInView({ phase }: { readonly phase: GameState["phase"] | null }) {
  const mark = useRef<HTMLSpanElement>(null)
  const compact = useCompact()
  const first = useRef(true)
  const card = phase !== null && CARD_PHASES.includes(phase)
  useEffect(() => {
    const line = mark.current?.parentElement
    if (!compact || !card || !line) return
    const still = first.current || matchMedia("(prefers-reduced-motion: reduce)").matches
    first.current = false
    const margin = parseFloat(getComputedStyle(line).scrollMarginTop) || 0
    // Where the line is in the page: the page scrolls to it, and back to it if what is above it grows (Safari keeps no anchor).
    const at = () => line.getBoundingClientRect().top + scrollY - margin
    let target = at()
    const align = (behavior: ScrollBehavior) => {
      if (Math.abs(scrollY - target) >= 2) scrollTo({ top: target, behavior })
    }
    // After the frame: the router puts a new page at its top once it is drawn.
    const frame = requestAnimationFrame(() => align(still ? "instant" : "smooth"))
    const watch = new ResizeObserver(() => {
      const now = at()
      if (Math.abs(now - target) < 1) return
      // Only if the table was in its place: someone who scrolled away is left there.
      const placed = Math.abs(scrollY - target) < 2
      target = now
      if (placed) align("instant")
    })
    watch.observe(document.body)
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
  }, [compact, card, phase])
  return <span ref={mark} hidden />
}
