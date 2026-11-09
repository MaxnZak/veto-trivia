import { startGame } from "@vet-rounds/engine"
import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router"
import { useCallback } from "react"
import { Button } from "@/components/ui/button"
import type { Act } from "@/game/act"
import { Board } from "@/game/components/board"
import { ChallengeProgress, PlayersRail, TableTalk } from "@/game/components/sidebar"
import { useCards } from "@/game/cards"
import { gameStore, useSavedGame } from "@/game/store"
import { useI18n } from "@/i18n"

export const Route = createFileRoute("/game")({ component: Game })

/** The shared screen during play (SPEC §4). Every move goes through the engine. */
function Game() {
  const { t } = useI18n()
  const saved = useSavedGame()
  const cards = useCards(saved?.source ?? "demo", !!saved)
  const navigate = useNavigate()

  const act = useCallback<Act>(
    (action) => {
      if (!cards.data) return
      const refused = gameStore.dispatch(action, cards.data.bank)
      if (refused) console.warn(`[game] ${action.type} refused: ${refused}`)
    },
    [cards.data],
  )

  if (!saved) return <Navigate to="/setup" />
  if (!cards.data) return <p>{cards.isError ? t("setup.bankUnavailable") : t("common.loading")}</p>

  const { state } = saved
  const { bank, byId } = cards.data
  const over = state.phase === "victory" || state.phase === "ended"
  const playAgain = () => {
    const result = startGame(saved.setup, { bank, random: Math.random, now: Date.now() })
    if (result.ok) gameStore.start({ ...saved, state: result.state })
  }
  const changeSetup = () => {
    gameStore.clear()
    void navigate({ to: "/setup", search: saved.source === "demo" ? { demo: true } : {} })
  }
  const quit = () => {
    if (window.confirm(t("game.quitConfirm"))) act({ type: "endGame" })
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_16rem]">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{t("game.round", { n: state.round })}</span>
          {!over && (
            <Button size="sm" variant="ghost" onClick={quit}>
              {t("game.quit")}
            </Button>
          )}
        </div>
        <Board state={state} byId={byId} act={act} onPlayAgain={playAgain} onChangeSetup={changeSetup} />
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
