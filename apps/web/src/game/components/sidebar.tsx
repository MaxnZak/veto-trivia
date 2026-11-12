import type { GameEvent, GameState } from "@vet-rounds/domain"
import { pointsHave, pointsNeeded, progressOf } from "@vet-rounds/engine"
import { ChipStack } from "@/components/game/chip"
import { DisciplineIcon } from "@/components/game/game-icon"
import { Panel } from "@/components/ui/panel"
import { useI18n } from "@/i18n"
import { cn } from "cn"
import { useLabels } from "../labels"

/** Who is on the spot: the stealer during a steal, otherwise the turn holder. */
export const spotlightId = (state: GameState): string =>
  state.phase === "stealAnswer" && state.turn.steal?.stealerId ? state.turn.steal.stealerId : state.turn.holderId

/**
 * Every player at the table (SPEC JEU-80..82): their points as a stack of
 * chips and as a figure. The player on the spot is ringed in brass, and only
 * their figure is brass: the accent stays rare.
 */
export function PlayersRail({ state }: { readonly state: GameState }) {
  const { t } = useI18n()
  const active = spotlightId(state)
  const need = pointsNeeded(state)
  return (
    <ul className="flex flex-col gap-2" aria-label={t("game.players")}>
      {state.players.map((p) => {
        const on = p.id === active
        const have = pointsHave(state, p)
        return (
          <li
            key={p.id}
            aria-current={on}
            className={cn(
              "grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl border-2 bg-felt-night px-3 py-2 text-ivory [.light_&]:bg-ivory-raised [.light_&]:text-ink",
              on ? "border-brass [.light_&]:border-felt" : "border-transparent [.light_&]:border-border",
            )}
          >
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-ivory font-display text-lg text-felt [.light_&]:bg-felt [.light_&]:text-ivory">
              {p.name.slice(0, 1)}
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="truncate font-bold">{p.name}</span>
              <ChipStack points={have} size={20} />
            </span>
            <span className={cn("font-display text-[1.75rem] leading-none tabular-nums", on && "text-brass [.light_&]:text-felt")}>
              {have}
              <small className="text-sm text-muted-foreground">/{need}</small>
            </span>
            <span className="sr-only">{t("game.helps", { monkeys: p.monkeys, escapes: p.escapes })}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** The spotlight player's goals, a bar per discipline in its own colour (SPEC JEU-81). */
export function ChallengeProgress({ state }: { readonly state: GameState }) {
  const labels = useLabels()
  const player = state.players.find((p) => p.id === spotlightId(state))
  if (!player) return null
  return (
    <Panel className="flex flex-col gap-2">
      <span className="text-sm font-semibold text-muted-foreground">{labels.challengeName(state.challenge)}</span>
      {progressOf(state, player).map((g) => (
        <div key={g.discipline} className="grid grid-cols-[32px_88px_1fr_40px] items-center gap-2 text-[15px] font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-ivory [.light_&]:border [.light_&]:bg-white">
            <DisciplineIcon discipline={g.discipline} className="size-[22px]" />
          </span>
          <span className="truncate">{labels.discipline(g.discipline)}</span>
          <span className="h-3 overflow-hidden rounded-full bg-felt [.light_&]:bg-[#e9e2cd]" role="progressbar" aria-label={labels.discipline(g.discipline)} aria-valuemin={0} aria-valuemax={g.need} aria-valuenow={Math.min(g.have, g.need)}>
            <i className="block h-full rounded-full" style={{ width: `${Math.min(100, (g.have / g.need) * 100)}%`, background: `var(--${g.discipline})` }} />
          </span>
          <b className={cn("text-right tabular-nums", g.done && "text-brass [.light_&]:text-felt")}>
            {g.have}/{g.need}
          </b>
        </div>
      ))}
    </Panel>
  )
}

/** Lines of table talk drawn; older ones are kept in the state but not shown. */
const SHOWN = 30
/*
 * A stable key per event: its time and kind, numbered among the events of the
 * same time and kind counted from the oldest. The engine copies the state on
 * each action, so the key comes from the content; it stays the same for an
 * event while newer ones arrive on top, and React adds one line instead of
 * redrawing them all.
 */
const keysOf = (log: ReadonlyArray<GameEvent>): Array<string> => {
  const seen = new Map<string, number>()
  const keys = new Array<string>(log.length)
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]
    if (!e) continue
    const base = `${e.at}-${e._tag}`
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    keys[i] = `${base}-${n}`
  }
  return keys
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
  const keys = keysOf(state.log)
  return (
    <ul className="flex flex-col gap-1 text-sm leading-snug text-muted-foreground" aria-label={t("game.tableTalk")}>
      {state.log.slice(0, SHOWN).map((e, i) => {
        const text = line(e)
        return text ? <li key={keys[i]}>{text}</li> : null
      })}
    </ul>
  )
}
