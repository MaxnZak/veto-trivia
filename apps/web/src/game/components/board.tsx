import { DIFFICULTIES, DISCIPLINES, POINTS, type Card, type GameState } from "@vet-rounds/domain"
import { pileKey, pointsHave, pointsNeeded, progressOf } from "@vet-rounds/engine"
import { makeIndex, type ScoreIndex } from "@vet-rounds/judge"
import { Dices } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Chip, ChipStack } from "@/components/game/chip"
import { Deck, gameShuffle } from "@/components/game/deck"
import { DisciplineIcon, GameIcon } from "@/components/game/game-icon"
import { CardImage } from "@/components/game/card-image"
import { PlayingCard } from "@/components/game/playing-card"
import { Button } from "@/components/ui/button"
import { Card as Sheet } from "@/components/ui/card"
import { useI18n } from "@/i18n"
import { cn } from "cn"
import type { Act } from "../act"
import { useLabels } from "../labels"
import { useFreshGame } from "../store"
import { useKeys } from "../use-keys"
import { localeOf } from "../view"
import { DiceTray } from "./dice-tray"
import { AnswerBlock, CARD_SLOT, CardActions, GAME_CARD, OptionList, PHONE_BAR, PHONE_STRIP, PHONE_TURN, QuestionPanel, TurnStrip } from "./question"
import { VoiceRecap } from "./voice-answer"

interface Props {
  readonly state: GameState
  readonly byId: ReadonlyMap<string, Card>
  readonly act: Act
  readonly onPlayAgain: () => void
  readonly onChangeSetup: () => void
  /** What the game-over screen offers about CPD records (create, view, or why there are none). */
  readonly recordsSlot?: ReactNode
}

/*
 * Rare words weigh more in the oral judge: the weights come from the whole bank
 * in play (SPEC §5.5). Tokenising the bank is costly, so it is done once per
 * bank (the cards query keeps the same map), not each time the board mounts.
 */
const indexes = new WeakMap<ReadonlyMap<string, Card>, ScoreIndex>()
const indexOf = (byId: ReadonlyMap<string, Card>): ScoreIndex => {
  let index = indexes.get(byId)
  if (!index) {
    index = makeIndex([...byId.values()].map((c) => ({ question: c.locales.en.prompt, answer: c.locales.en.answer })))
    indexes.set(byId, index)
  }
  return index
}

/*
 * The centre of the table (Tapis): one view per engine phase (SPEC §4.4).
 * The card is the only ivory object here; decisions of the table (whose turn,
 * which discipline, who buzzed in) are laid directly on the felt.
 */
export function Board({ state, byId, act, onPlayAgain, onChangeSetup, recordsSlot }: Props) {
  const card = state.turn.card ? byId.get(state.turn.card.id) : undefined
  const index = indexOf(byId)
  // A card drawn before our eyes is turned over; one found face up (a reload, a return from the Monkey) is not.
  const [seen, setSeen] = useState({ phase: state.phase, drawn: false })
  if (seen.phase !== state.phase) setSeen({ phase: state.phase, drawn: seen.phase === "ready" && state.phase === "question" })
  const drawn = seen.phase === state.phase && seen.drawn
  switch (state.phase) {
    case "turnStart":
      // Nothing has happened yet: the pack is on the table. The same view as "ready", so a shuffle still playing is not cut short by the throw.
      return state.log[0]?._tag === "GameStarted" ? <FaceDown state={state} act={act} /> : <TurnStart state={state} act={act} />
    case "chooseDiscipline":
      return <ChooseDiscipline state={state} act={act} />
    case "chooseDifficulty":
      return <ChooseDifficulty state={state} act={act} />
    case "ready":
      return <FaceDown state={state} act={act} />
    case "question":
    case "stealAnswer":
      return card ? <QuestionPanel key={`${card.id}-${state.phase}`} state={state} card={card} act={act} index={index} flip={drawn} /> : null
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

/** A decision of the table, laid on the felt. */
function Stage({ children, className, label }: { readonly children: ReactNode; readonly className?: string; readonly label?: string }) {
  return (
    <section className={cn("flex w-full max-w-[640px] flex-col gap-6", className)} aria-label={label}>
      {children}
    </section>
  )
}

/** What a "choose" face asks. Smaller on a phone, where the dice lie above it (phone-table.tsx) and the choices must stay within reach (SPEC TRV-21). */
/** The question a choice asks: short enough on a phone to leave the choices on screen (SPEC TRV-21). */
const CHOICE_TITLE = "text-[1.375rem] leading-tight sm:text-[2.5rem]"

/** A choice set on the felt: an ivory tile. */
const tile = "flex cursor-pointer flex-col items-center gap-2 rounded-2xl bg-ivory p-3 text-[15px] sm:p-4 sm:text-[17px] font-bold text-ink shadow-[0_5px_0_var(--felt-night)] transition-[transform,box-shadow] duration-150 ease-ui active:translate-y-1 active:shadow-[0_1px_0_var(--felt-night)] [.light_&]:border [.light_&]:bg-white [.light_&]:shadow-[0_4px_0_#d6cdb2]"

function TurnStart({ state, act }: { readonly state: GameState; readonly act: Act }) {
  const { t } = useI18n()
  const bonus = state.turn.isBonus
  const go = () => act(bonus ? { type: "beginBonusChoice" } : { type: "roll" })
  useKeys({ primary: go })
  return (
    <Stage>
      <p className="text-muted-foreground">
        {bonus ? t("game.bonusIntro") : state.turn.streak > 1 ? t("game.streak", { n: state.turn.streak, limit: state.rules.streakLimit }) : t("game.roundTurn", { n: state.round })}
      </p>
      <h2 className="text-[4.5rem]">{state.players.find((p) => p.id === state.turn.holderId)?.name}</h2>
      <p className="max-w-[560px] text-lg text-muted-foreground">{bonus ? (state.soloDiscipline ? t("game.bonusPickDifficulty") : t("game.bonusPick")) : state.soloDiscipline ? t("game.throwDieHint") : t("game.throwDiceHint")}</p>
      <div className="flex flex-wrap items-center gap-4">
        <Button size="lg" onClick={go}>
          {!bonus && <Dices />}
          {bonus ? t("game.chooseCard") : state.soloDiscipline ? t("game.throwDie") : t("game.throwDice")}
        </Button>
        <span className="text-sm text-muted-foreground">{t("game.keysHint")}</span>
      </div>
    </Stage>
  )
}

function ChooseDiscipline({ state, act }: { readonly state: GameState; readonly act: Act }) {
  const { t } = useI18n()
  const labels = useLabels()
  return (
    <Stage>
      <p className="text-muted-foreground max-sm:hidden">{t("game.yourChoice")}</p>
      <h2 className={CHOICE_TITLE}>{state.turn.isBonus ? t("game.pickAnyDiscipline") : t("game.dieChoseDiscipline")}</h2>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {DISCIPLINES.map((d) => (
          <button key={d} type="button" className={cn(tile, "max-sm:text-[13px] max-sm:leading-tight")} onClick={() => act({ type: "chooseDiscipline", discipline: d })}>
            <DisciplineIcon discipline={d} className="size-10 sm:size-[52px]" />
            <span className="text-center break-words hyphens-auto">{labels.discipline(d)}</span>
          </button>
        ))}
      </div>
    </Stage>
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
    <Stage>
      <p className="text-muted-foreground max-sm:hidden">{t("game.yourChoice")}</p>
      <h2 className={CHOICE_TITLE}>
        {labels.discipline(discipline)} — {need > 0 ? t("game.needPoints", { n: need }) : t("game.alreadyBanked")}
      </h2>
      <div className="grid grid-cols-2 gap-2 sm:gap-4">
        {DIFFICULTIES.map((d) => {
          const left = state.deck[pileKey(discipline, d)]?.length ?? 0
          return (
            <button key={d} type="button" className={cn(tile, "flex-row justify-start gap-3 text-left sm:gap-4")} onClick={() => act({ type: "chooseDifficulty", difficulty: d })}>
              <span className="sm:hidden">
                <Chip difficulty={d} size={40} />
              </span>
              <span className="max-sm:hidden">
                <Chip difficulty={d} size={56} />
              </span>
              <span className="flex flex-col">
                <span>
                  {labels.difficulty(d)} · +{POINTS[d]}
                </span>
                <span className="text-xs font-medium text-[#5f5a4c] sm:text-sm">
                  {need > 0 && POINTS[d] >= need ? `${t("game.finishesIt")} · ` : ""}
                  {t("game.cardsLeft", { n: left })}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </Stage>
  )
}

/**
 * The card waits face down on the table, in two moments. When the dice have
 * spoken, it is the card to draw (SPEC JEU-05). Before the first throw of a
 * game, it is the pack: a game started on this screen sees it shuffled, once
 * (SPEC TRV-12), and the dice can be thrown meanwhile. Both are this one
 * view, so the card does not move between them.
 */
function FaceDown({ state, act }: { readonly state: GameState; readonly act: Act }) {
  const { t } = useI18n()
  const labels = useLabels()
  const opening = state.phase === "turnStart"
  // Shuffled once: it goes on to its end even if the dice are thrown before, which ends the "fresh" game.
  const fresh = useFreshGame()
  const [shuffle, setShuffle] = useState(fresh)
  // Riffle or spread on the felt, drawn once for this table (the owner likes both).
  const [variant] = useState(() => gameShuffle())
  if (fresh && !shuffle) setShuffle(true)
  const go = () => act(opening ? { type: "roll" } : { type: "draw" })
  useKeys({ primary: go })
  const { discipline, difficulty } = state.turn
  // A phone has no side tray: the Monkey and the Escape sit on the line of who plays.
  const tokens = <DiceTray compact state={state} act={act} className="ml-auto lg:hidden" />
  const fell = `${discipline ? labels.discipline(discipline) : ""} · ${difficulty ? `${labels.difficulty(difficulty)} (+${POINTS[difficulty]})` : ""}`
  return (
    <section className={cn("flex w-full flex-col items-center gap-4", PHONE_TURN)} aria-label={opening ? t("game.roundTurn", { n: state.round }) : t("game.dice")}>
      {opening ? (
        // As tall as the strip above a card in play, so the card is already in its place.
        <div className={cn("flex min-h-8 w-full max-w-[560px] items-center gap-x-3 text-[15px]", PHONE_STRIP)}>
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
            <h2 className="text-[1.75rem] leading-8">{state.players.find((p) => p.id === state.turn.holderId)?.name}</h2>
            <span className="text-muted-foreground">{t("game.roundTurn", { n: state.round })}</span>
          </div>
          {tokens}
        </div>
      ) : (
        <TurnStrip state={state}>{tokens}</TurnStrip>
      )}
      <div className={CARD_SLOT}>
        <Deck shuffle={shuffle} variant={variant} className={GAME_CARD} />
      </div>
      <div className={cn(PHONE_BAR, "flex-row flex-wrap justify-center gap-4 max-lg:gap-3")}>
        {/* Before the throw the hint repeats the button: a phone keeps the room for the card. */}
        <span className={cn("text-muted-foreground", opening && "max-lg:hidden", !opening && "max-lg:basis-full max-lg:text-center max-lg:text-sm")}>{opening ? (state.soloDiscipline ? t("game.throwDieHint") : t("game.throwDiceHint")) : fell}</span>
        <Button size="lg" onClick={go}>
          {opening && <Dices />}
          {opening ? (state.soloDiscipline ? t("game.throwDie") : t("game.throwDice")) : t("game.draw")}
        </Button>
      </div>
    </section>
  )
}

function PlayerPicker({ state, title, lead, onPick, onCancel, cancelLabel, kicker }: {
  readonly state: GameState
  readonly title: string
  readonly lead: string
  readonly onPick: (id: string) => void
  readonly onCancel: () => void
  readonly cancelLabel: string
  readonly kicker?: ReactNode
}) {
  const others = state.players.filter((p) => p.id !== state.turn.holderId)
  useKeys({ primary: onCancel })
  return (
    <Stage>
      {kicker}
      <h2 className="text-[2.5rem]">{title}</h2>
      <p className="max-w-[560px] text-lg text-muted-foreground">{lead}</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {others.map((p) => (
          <button key={p.id} type="button" className={tile} onClick={() => onPick(p.id)}>
            <span aria-hidden="true" className="grid size-16 place-items-center rounded-full bg-felt font-display text-3xl text-ivory">
              {p.name.slice(0, 1)}
            </span>
            <span>{p.name}</span>
            <span className="text-sm font-medium text-[#5f5a4c] tabular-nums">
              {pointsHave(state, p)}/{pointsNeeded(state)}
            </span>
          </button>
        ))}
      </div>
      <Button variant="ghost" className="self-start" onClick={onCancel}>
        {cancelLabel}
      </Button>
    </Stage>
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
      kicker={<span className="inline-flex h-8 items-center self-start rounded-lg bg-brass px-3 text-sm font-bold text-ink">{t("game.steal")}</span>}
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
    <Stage>
      <div className="flex items-center gap-4">
        <GameIcon name="monkey" className="size-16 text-ivory [.light_&]:text-felt" />
        <h2 className="text-[2.5rem]">{t("game.didHelp", { helper })}</h2>
      </div>
      <p className="max-w-[560px] text-lg text-muted-foreground">{t("game.didHelpLead", { helper })}</p>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" variant="success" onClick={() => act({ type: "judgeHelper", helped: true })}>
          {t("game.helpedYes")}
        </Button>
        <Button size="lg" variant="secondary" onClick={() => act({ type: "judgeHelper", helped: false })}>
          {t("game.helpedNo")}
        </Button>
      </div>
    </Stage>
  )
}

/** Who plays next, in the engine's order: bonus question, then streak, then the next seat. */
const nextName = (state: GameState): string => {
  const id = state.pendingBonusId ?? state.pendingStreak?.playerId ?? state.players[(state.seat + 1) % state.players.length]?.id
  return state.players.find((p) => p.id === id)?.name ?? ""
}

/** The card stays on the table, answer printed; the outcome is on the felt below (SPEC JEU-07). */
function TurnEnd({ state, card, act }: { readonly state: GameState; readonly card: Card | undefined; readonly act: Act }) {
  const { t, locale } = useI18n()
  const labels = useLabels()
  const turn = state.turn
  const next = () => act({ type: "next" })
  useKeys({ primary: next })
  const stolen = turn.steal?.result === "correct"
  const won = turn.result === "correct"
  const headline = won ? t("game.wonPoints", { n: turn.difficulty ? POINTS[turn.difficulty] : 0 }) : stolen ? t("game.stoleIt", { p: labels.player(state.players, turn.steal?.stealerId ?? null) }) : t("game.noCard")
  const view = card ? localeOf(card, locale) : null
  const picked = (stolen ? turn.steal?.attempts : turn.attempts)?.at(-1)
  return (
    <>
    <section className={cn("flex w-full flex-col items-center gap-4", PHONE_TURN)} aria-label={headline}>
      {/* On a phone the line of who played stays, so the card stays where it was. */}
      <TurnStrip state={state} className="lg:hidden" />
      {card && view && turn.discipline && turn.difficulty && (
        <div className={CARD_SLOT}>
        <PlayingCard discipline={turn.discipline} difficulty={turn.difficulty} className={GAME_CARD}>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            <p className="text-[15px] text-muted-foreground">
              {labels.player(state.players, turn.holderId)} · {labels.discipline(turn.discipline)} · {labels.difficulty(turn.difficulty)}
            </p>
            <h2 className="text-[1.25rem] text-heading">{view.prompt}</h2>
            <CardImage path={card.image} />
            {view.choices && <OptionList view={view} picked={picked} revealed disabled />}
            <AnswerBlock card={card} missed={!won && !stolen} />
          </div>
        </PlayingCard>
        </div>
      )}
      <VoiceRecap state={state} />
      {turn.substitutedFrom && <p className="text-sm text-muted-foreground">{t("game.substituted", { requested: labels.difficulty(turn.substitutedFrom) })}</p>}
      {/* On a phone the outcome and "Next" are at the bottom of the screen, under the card. */}
      <div className={cn(PHONE_BAR, "flex-row flex-wrap justify-center gap-6 max-lg:gap-x-4 max-lg:gap-y-3")}>
        <span className="flex items-center gap-3">
          <span className="font-display text-[2.5rem] leading-none text-heading max-lg:text-[1.75rem]">{headline}</span>
          {(won || stolen) && turn.difficulty && <Chip difficulty={turn.difficulty} size={52} />}
        </span>
        <Button size="lg" onClick={next}>
          {t("game.next", { p: nextName(state) })}
        </Button>
      </div>
    </section>
    {card && <CardActions card={card} />}
    </>
  )
}

/** End of the game: the winner and the table, ranked by points, on a score card (SPEC JEU-90, JEU-91). */
function GameOver({ state, onPlayAgain, onChangeSetup, recordsSlot }: { readonly state: GameState; readonly onPlayAgain: () => void; readonly onChangeSetup: () => void; readonly recordsSlot: ReactNode }) {
  const { t } = useI18n()
  const labels = useLabels()
  const ranked = [...state.players].sort((a, b) => pointsHave(state, b) - pointsHave(state, a))
  return (
    <Stage className="max-w-[720px]">
      <p className="text-muted-foreground">{state.phase === "victory" ? t("game.challengeComplete") : t("game.gameEnded")}</p>
      {state.winnerId && (
        <div className="flex items-center gap-4">
          <GameIcon name="trophyCup" className="size-20 text-brass" />
          <h2 className="text-[4.5rem]">{labels.player(state.players, state.winnerId)}</h2>
        </div>
      )}
      <Sheet className="gap-2 p-6">
        <table className="w-full text-left tabular-nums">
          <thead>
            <tr className="border-b-2 border-felt text-sm text-muted-foreground">
              <th className="py-2 font-semibold">{t("game.player")}</th>
              <th className="font-semibold">{t("game.points")}</th>
              <th className="font-semibold">{t("game.correct")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {ranked.map((p) => (
              <tr key={p.id} className="border-b last:border-b-0">
                <td className="py-3 font-bold">{p.name}</td>
                <td>
                  {pointsHave(state, p)}/{pointsNeeded(state)}
                </td>
                <td>
                  {p.correct}/{p.answered}
                </td>
                <td>
                  <ChipStack points={pointsHave(state, p)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Sheet>
      <div className="flex flex-wrap items-center gap-3">
        {recordsSlot}
        <Button variant={recordsSlot ? "secondary" : "default"} onClick={onPlayAgain}>
          {t("game.playAgain")}
        </Button>
        <Button variant="ghost" onClick={onChangeSetup}>
          {t("game.changeSetup")}
        </Button>
      </div>
    </Stage>
  )
}
