import type { GameEvent, GameState } from "@vet-rounds/domain"
import { pointsHave, pointsNeeded, progressOf } from "@vet-rounds/engine"
import { useI18n } from "@/i18n"
import { cn } from "cn"
import { useLabels } from "../labels"

/** Who is on the spot: the stealer during a steal, otherwise the turn holder. */
export const spotlightId = (state: GameState): string =>
  state.phase === "stealAnswer" && state.turn.steal?.stealerId ? state.turn.steal.stealerId : state.turn.holderId

/** Every player's progress and helps (SPEC JEU-80..82). */
export function PlayersRail({ state }: { readonly state: GameState }) {
  const { t } = useI18n()
  const active = spotlightId(state)
  const need = pointsNeeded(state)
  return (
    <ul className="flex flex-col gap-2" aria-label={t("game.players")}>
      {state.players.map((p) => (
        <li key={p.id} className={cn("rounded-md border p-2", p.id === active && "border-primary")} aria-current={p.id === active}>
          <div className="flex justify-between font-medium">
            <span>{p.name}</span>
            <span>
              {pointsHave(state, p)}/{need}
            </span>
          </div>
          <div className="text-xs text-muted-foreground">{t("game.helps", { monkeys: p.monkeys, escapes: p.escapes })}</div>
        </li>
      ))}
    </ul>
  )
}

/** The spotlight player's goals, discipline by discipline (SPEC JEU-81). */
export function ChallengeProgress({ state }: { readonly state: GameState }) {
  const labels = useLabels()
  const player = state.players.find((p) => p.id === spotlightId(state))
  if (!player) return null
  return (
    <div className="flex flex-col gap-1">
      <div className="font-medium">{labels.challengeName(state.challenge)}</div>
      {progressOf(state, player).map((g) => (
        <div key={g.discipline} className="flex justify-between text-sm">
          <span>{labels.discipline(g.discipline)}</span>
          <span className={cn(g.done && "font-semibold")}>
            {g.have}/{g.need}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Table talk: the latest events, newest first (SPEC JEU-83). */
export function TableTalk({ state }: { readonly state: GameState }) {
  const { t } = useI18n()
  const labels = useLabels()
  const name = (id: string) => labels.player(state.players, id)
  const line = (e: GameEvent): string | null => {
    switch (e._tag) {
      case "GameStarted":
        return t("log.started")
      case "DisciplineChosen":
        return t("log.chose", { p: name(e.playerId), value: labels.discipline(e.discipline) })
      case "DifficultyChosen":
        return t("log.chose", { p: name(e.playerId), value: labels.difficulty(e.difficulty) })
      case "DifficultySubstituted":
        return t("log.substituted", { requested: labels.difficulty(e.requested), dealt: labels.difficulty(e.dealt) })
      case "DisciplineEmpty":
        return t("log.empty", { d: labels.discipline(e.discipline) })
      case "Escaped":
        return t("log.escaped", { p: name(e.playerId) })
      case "MonkeyCalled":
        return t("log.monkey", { p: name(e.playerId), helper: name(e.helperId) })
      case "Answered":
        return null
      case "CardWon":
        return t(e.role === "steal" ? "log.stole" : "log.won", { p: name(e.playerId), n: e.points, d: labels.discipline(e.discipline) })
      case "CardMissed":
        return t("log.missed", { p: name(e.playerId), d: labels.discipline(e.discipline) })
      case "NothingToSteal":
        return t("log.nothingToSteal")
      case "StealClaimed":
        return t("log.stealClaimed", { p: name(e.playerId) })
      case "NobodyStole":
        return t("log.nobodyStole")
      case "HelperRewarded":
        return t("log.helperRewarded", { p: name(e.helperId) })
      case "HelperNotRewarded":
        return t("log.helperNotRewarded", { p: name(e.helperId) })
      case "StreakContinues":
        return t("log.streak", { p: name(e.playerId), n: e.next, limit: e.limit })
      case "StreakCapped":
        return t("log.streakCapped", { p: name(e.playerId), limit: e.limit })
      case "Victory":
        return t("log.victory", { p: name(e.playerId) })
      case "GameEnded":
        return t("log.ended")
    }
  }
  return (
    <ul className="flex flex-col gap-1 text-sm" aria-label={t("game.tableTalk")}>
      {state.log.map((e, i) => {
        const text = line(e)
        return text ? <li key={`${e.at}-${i}`}>{text}</li> : null
      })}
    </ul>
  )
}
