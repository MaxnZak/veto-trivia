import { buildSession } from "@vet-rounds/cpd"
import { startGame, tallies } from "@vet-rounds/engine"
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router"
import { useCallback, useState } from "react"
import { Button } from "@/components/ui/button"
import { cpdStore, useCpdCopy } from "@/cpd/store"
import { requestSync } from "@/cpd/sync"
import type { Act } from "@/game/act"
import { Attendance, type Confirmations } from "@/game/components/attendance"
import { Board } from "@/game/components/board"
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
  const saved = useSavedGame()
  const cards = useCards(saved?.source ?? "demo", !!saved)
  const copy = useCpdCopy()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const [step, setStep] = useState<"play" | "ending" | "attendance">("play")
  // The table chose to end without records: do not warn them again.
  const [declined, setDeclined] = useState(false)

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
    <p className="rounded-md border p-3 text-sm">
      {t("game.demoNoRecords")}{" "}
      <Link to="/" className="underline">
        {t("landing.signIn")}
      </Link>
    </p>
  ) : recorded ? (
    <Button asChild>
      <Link to="/records/$sessionId" params={{ sessionId: state.session.id }}>
        {t("game.viewRecords")}
      </Link>
    </Button>
  ) : answered ? (
    <Button onClick={() => setStep("attendance")}>{t("game.createRecords")}</Button>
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
    <div className="grid gap-6 lg:grid-cols-[1fr_16rem]">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {t("game.round", { n: state.round })}
            {demo && ` · ${t("game.demoBadge")}`}
          </span>
          {!over && step === "play" && (
            <Button size="sm" variant="ghost" onClick={() => void quit()}>
              {t("game.quit")}
            </Button>
          )}
        </div>
        {step === "ending" && !over ? (
          <section className="flex flex-col gap-3 rounded-md border p-4" aria-label={t("game.quit")}>
            <h2 className="font-semibold">{t("game.endTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("game.endLead")}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  act({ type: "endGame" })
                  setStep("attendance")
                }}
              >
                {t("game.endWithRecords")}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setDeclined(true)
                  act({ type: "endGame" })
                  setStep("play")
                }}
              >
                {t("game.endWithoutRecords")}
              </Button>
              <Button variant="ghost" onClick={() => setStep("play")}>
                {t("game.keepPlaying")}
              </Button>
            </div>
          </section>
        ) : (
          <Board state={state} byId={byId} act={act} onPlayAgain={playAgain} onChangeSetup={changeSetup} recordsSlot={over ? recordsSlot : null} />
        )}
      </div>
      <aside className="flex flex-col gap-6">
        <ChallengeProgress state={state} />
        <PlayersRail state={state} />
        <div>
          <h3 className="mb-2 text-sm font-medium">{t("game.tableTalk")}</h3>
          <TableTalk state={state} />
        </div>
      </aside>
    </div>
  )
}
