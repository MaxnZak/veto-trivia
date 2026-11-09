import { DIFFICULTIES, DISCIPLINES, POINTS, type Card, type GameState } from "@vet-rounds/domain"
import { pileKey, pointsHave, pointsNeeded, progressOf } from "@vet-rounds/engine"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"
import { useLabels } from "../labels"
import { useKeys } from "../use-keys"
import { AnswerBlock, QuestionPanel } from "./question"

import type { Act } from "../act"

interface Props {
  readonly state: GameState
  readonly byId: ReadonlyMap<string, Card>
  readonly act: Act
  readonly onPlayAgain: () => void
  readonly onChangeSetup: () => void
  /** What the game-over screen offers about CPD records (create, view, or why there are none). */
  readonly recordsSlot?: ReactNode
}

/** The centre of the screen: one view per engine phase (SPEC §4.4). */
export function Board({ state, byId, act, onPlayAgain, onChangeSetup, recordsSlot }: Props) {
  const card = state.turn.card ? byId.get(state.turn.card.id) : undefined
  switch (state.phase) {
    case "turnStart":
      return <TurnStart state={state} act={act} />
    case "chooseDiscipline":
      return <ChooseDiscipline state={state} act={act} />
    case "chooseDifficulty":
      return <ChooseDifficulty state={state} act={act} />
    case "ready":
      return <Ready state={state} act={act} />
    case "question":
    case "stealAnswer":
      return card ? <QuestionPanel key={`${card.id}-${state.phase}`} state={state} card={card} act={act} /> : null
    case "monkeyPick":
      return <MonkeyPick state={state} act={act} />
    case "monkeyJudge":
      return <MonkeyJudge state={state} act={act} />
    case "stealPick":
      return <StealPick state={state} act={act} />
    case "turnEnd":
      return <TurnEnd state={state} card={card} act={act} />
    case "victory":
    case "ended":
      return <GameOver state={state} onPlayAgain={onPlayAgain} onChangeSetup={onChangeSetup} recordsSlot={recordsSlot} />
  }
}

function Holder({ state }: { readonly state: GameState }) {
  return <>{state.players.find((p) => p.id === state.turn.holderId)?.name}</>
}

function TurnStart({ state, act }: { readonly state: GameState; readonly act: Act }) {
  const { t } = useI18n()
  const bonus = state.turn.isBonus
  const go = () => act(bonus ? { type: "beginBonusChoice" } : { type: "roll" })
  useKeys({ primary: go })
  return (
    <section className="flex flex-col items-start gap-4">
      <p className="text-sm text-muted-foreground">
        {bonus ? t("game.bonusIntro") : state.turn.streak > 1 ? t("game.streak", { n: state.turn.streak, limit: state.rules.streakLimit }) : t("game.roundTurn", { n: state.round })}
      </p>
      <h2 className="text-3xl font-bold">
        <Holder state={state} />
      </h2>
      <p>{bonus ? (state.soloDiscipline ? t("game.bonusPickDifficulty") : t("game.bonusPick")) : state.soloDiscipline ? t("game.throwDieHint") : t("game.throwDiceHint")}</p>
      <Button size="lg" onClick={go}>
        {bonus ? t("game.chooseCard") : state.soloDiscipline ? t("game.throwDie") : t("game.throwDice")}
      </Button>
    </section>
  )
}

function ChooseDiscipline({ state, act }: { readonly state: GameState; readonly act: Act }) {
  const { t } = useI18n()
  const labels = useLabels()
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold">{t("game.yourChoice")}</h2>
      <p>{state.turn.isBonus ? t("game.pickAnyDiscipline") : t("game.dieChoseDiscipline")}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {DISCIPLINES.map((d) => (
          <Button key={d} variant="outline" onClick={() => act({ type: "chooseDiscipline", discipline: d })}>
            {labels.discipline(d)}
          </Button>
        ))}
      </div>
    </section>
  )
}

/** Shows what each colour pays and what is left to win in this discipline (SPEC JEU-04). */
function ChooseDifficulty({ state, act }: { readonly state: GameState; readonly act: Act }) {
  const { t } = useI18n()
  const labels = useLabels()
  const discipline = state.turn.discipline
  const holder = state.players.find((p) => p.id === state.turn.holderId)
  if (!discipline || !holder) return null
  const goal = progressOf(state, holder).find((g) => g.discipline === discipline)
  const need = goal ? goal.need - goal.have : 0
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold">{t("game.yourChoice")}</h2>
      <p>
        {labels.discipline(discipline)} — {need > 0 ? t("game.needPoints", { n: need }) : t("game.alreadyBanked")}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {DIFFICULTIES.map((d) => {
          const left = state.deck[pileKey(discipline, d)]?.length ?? 0
          return (
            <Button key={d} variant="outline" className="h-auto flex-col items-start py-3" onClick={() => act({ type: "chooseDifficulty", difficulty: d })}>
              <span className="font-semibold">
                {labels.difficulty(d)} · +{POINTS[d]}
              </span>
              <span className="text-xs text-muted-foreground">
                {need > 0 && POINTS[d] >= need ? `${t("game.finishesIt")} · ` : ""}
                {t("game.cardsLeft", { n: left })}
              </span>
            </Button>
          )
        })}
      </div>
    </section>
  )
}

function Ready({ state, act }: { readonly state: GameState; readonly act: Act }) {
  const { t } = useI18n()
  const labels = useLabels()
  const holder = state.players.find((p) => p.id === state.turn.holderId)
  const draw = () => act({ type: "draw" })
  useKeys({ primary: draw })
  const { discipline, difficulty, dice } = state.turn
  return (
    <section className="flex flex-col items-start gap-4">
      {dice && (
        <p className="text-sm text-muted-foreground" aria-label={t("game.dice")}>
          {dice.discipline !== null && `${dice.discipline === "choose" ? t("game.choiceFace") : labels.discipline(dice.discipline)} · `}
          {dice.difficulty === "choose" ? t("game.choiceFace") : labels.difficulty(dice.difficulty)}
        </p>
      )}
      <h2 className="text-2xl font-semibold">
        {discipline && labels.discipline(discipline)} · {difficulty && `${labels.difficulty(difficulty)} (+${POINTS[difficulty]})`}
      </h2>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={draw}>
          {t("game.draw")}
        </Button>
        {holder && holder.escapes > 0 && (
          <Button variant="outline" onClick={() => act({ type: "escape" })}>
            {t("game.escape", { n: holder.escapes })}
          </Button>
        )}
      </div>
    </section>
  )
}

function PlayerPicker({ state, title, lead, onPick, onCancel, cancelLabel }: {
  readonly state: GameState
  readonly title: string
  readonly lead: string
  readonly onPick: (id: string) => void
  readonly onCancel: () => void
  readonly cancelLabel: string
}) {
  const others = state.players.filter((p) => p.id !== state.turn.holderId)
  useKeys({ primary: onCancel })
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <p>{lead}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {others.map((p) => (
          <Button key={p.id} variant="outline" className="h-auto flex-col py-3" onClick={() => onPick(p.id)}>
            <span>{p.name}</span>
            <span className="text-xs text-muted-foreground">
              {pointsHave(state, p)}/{pointsNeeded(state)}
            </span>
          </Button>
        ))}
      </div>
      <Button variant="ghost" className="self-start" onClick={onCancel}>
        {cancelLabel}
      </Button>
    </section>
  )
}

function MonkeyPick({ state, act }: { readonly state: GameState; readonly act: Act }) {
  const { t } = useI18n()
  return (
    <PlayerPicker
      state={state}
      title={t("game.callMonkey")}
      lead={t("game.callMonkeyLead")}
      onPick={(helperId) => act({ type: "pickHelper", helperId })}
      onCancel={() => act({ type: "cancelMonkey" })}
      cancelLabel={t("game.neverMind")}
    />
  )
}

function StealPick({ state, act }: { readonly state: GameState; readonly act: Act }) {
  const { t } = useI18n()
  const labels = useLabels()
  return (
    <PlayerPicker
      state={state}
      title={t("game.upForGrabs")}
      lead={t("game.upForGrabsLead", { p: labels.player(state.players, state.turn.holderId) })}
      onPick={(stealerId) => act({ type: "pickStealer", stealerId })}
      onCancel={() => act({ type: "noSteal" })}
      cancelLabel={t("game.nobody")}
    />
  )
}

function MonkeyJudge({ state, act }: { readonly state: GameState; readonly act: Act }) {
  const { t } = useI18n()
  const labels = useLabels()
  const helper = labels.player(state.players, state.turn.helperId)
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold">{t("game.didHelp", { helper })}</h2>
      <p>{t("game.didHelpLead", { helper })}</p>
      <div className="flex gap-2">
        <Button onClick={() => act({ type: "judgeHelper", helped: true })}>{t("game.helpedYes")}</Button>
        <Button variant="secondary" onClick={() => act({ type: "judgeHelper", helped: false })}>
          {t("game.helpedNo")}
        </Button>
      </div>
    </section>
  )
}

/** Who plays next, in the engine's order: bonus question, then streak, then the next seat. */
const nextName = (state: GameState): string => {
  const id = state.pendingBonusId ?? state.pendingStreak?.playerId ?? state.players[(state.seat + 1) % state.players.length]?.id
  return state.players.find((p) => p.id === id)?.name ?? ""
}

function TurnEnd({ state, card, act }: { readonly state: GameState; readonly card: Card | undefined; readonly act: Act }) {
  const { t } = useI18n()
  const labels = useLabels()
  const turn = state.turn
  const next = () => act({ type: "next" })
  useKeys({ primary: next })
  const stolen = turn.steal?.result === "correct"
  const points = turn.difficulty ? POINTS[turn.difficulty] : 0
  const headline =
    turn.result === "correct"
      ? t("game.wonPoints", { n: points })
      : stolen
        ? t("game.stoleIt", { p: labels.player(state.players, turn.steal?.stealerId ?? null) })
        : t("game.noCard")
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-3xl font-bold">{headline}</h2>
      {turn.substitutedFrom && <p className="text-sm text-muted-foreground">{t("game.substituted", { requested: labels.difficulty(turn.substitutedFrom) })}</p>}
      {card && <AnswerBlock card={card} />}
      <Button size="lg" className="self-start" onClick={next}>
        {t("game.next", { p: nextName(state) })}
      </Button>
    </section>
  )
}

/** End of the game: the winner and the table, ranked by points (SPEC JEU-90, JEU-91). */
function GameOver({ state, onPlayAgain, onChangeSetup, recordsSlot }: { readonly state: GameState; readonly onPlayAgain: () => void; readonly onChangeSetup: () => void; readonly recordsSlot: ReactNode }) {
  const { t } = useI18n()
  const labels = useLabels()
  const ranked = [...state.players].sort((a, b) => pointsHave(state, b) - pointsHave(state, a))
  return (
    <section className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{state.phase === "victory" ? t("game.challengeComplete") : t("game.gameEnded")}</p>
      {state.winnerId && <h2 className="text-3xl font-bold">{labels.player(state.players, state.winnerId)}</h2>}
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th className="py-1">{t("game.player")}</th>
            <th>{t("game.points")}</th>
            <th>{t("game.correct")}</th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((p) => (
            <tr key={p.id} className="border-t">
              <td className="py-1">{p.name}</td>
              <td>
                {pointsHave(state, p)}/{pointsNeeded(state)}
              </td>
              <td>
                {p.correct}/{p.answered}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {recordsSlot}
      <div className="flex flex-wrap gap-2">
        <Button variant={recordsSlot ? "outline" : "default"} onClick={onPlayAgain}>
          {t("game.playAgain")}
        </Button>
        <Button variant="outline" onClick={onChangeSetup}>
          {t("game.changeSetup")}
        </Button>
      </div>
    </section>
  )
}
