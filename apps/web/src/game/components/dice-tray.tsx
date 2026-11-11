import type { GameState } from "@vet-rounds/domain"
import { choiceFace, Die, difficultyFace, disciplineFace, restFace } from "@/components/game/die"
import { DisciplineIcon, GameIcon } from "@/components/game/game-icon"
import { useI18n } from "@/i18n"
import { cn } from "cn"
import type { Act } from "../act"
import { useLabels } from "../labels"

/*
 * The left of the table (Tapis): the dice as they fell, and the holder's
 * Monkey and Escape tokens. The tokens are the buttons themselves; they only
 * answer when the rules allow (SPEC JEU-30..41) and fade at zero.
 */
export function DiceTray({ state, act, size = 112, compact = false, className }: { readonly state: GameState; readonly act: Act; readonly size?: number; /** Tokens only, smaller: on a phone the card's corners already say the discipline and the points. */ readonly compact?: boolean; readonly className?: string | undefined }) {
  const { t } = useI18n()
  const labels = useLabels()
  const { dice, discipline, difficulty } = state.turn
  const holder = state.players.find((p) => p.id === state.turn.holderId)
  const untouched = !state.turn.answerShown && state.turn.attempts.length === 0
  const canMonkey = state.phase === "question" && untouched && !state.turn.monkeyUsed && state.players.length > 1 && (holder?.monkeys ?? 0) > 0
  const canEscape = (state.phase === "ready" || (state.phase === "question" && untouched)) && (holder?.escapes ?? 0) > 0

  const disciplineDie = state.soloDiscipline ? (
    <figure className="inline-flex flex-col items-center gap-5 p-2">
      <div className="grid place-items-center rounded-[22%] border-[3px] border-dashed border-brass" style={{ width: size, height: size }}>
        <DisciplineIcon discipline={state.soloDiscipline} className="size-1/2" />
      </div>
      <figcaption className="max-w-[160px] text-center text-sm font-bold text-ivory [.light_&]:text-ink">{t("game.disciplineOnTable", { d: labels.discipline(state.soloDiscipline) })}</figcaption>
    </figure>
  ) : !dice ? (
    <Die face={restFace()} size={size} tilt={-4} />
  ) : dice.discipline === "choose" || dice.discipline === null ? (
    <Die face={choiceFace()} size={size} tilt={-6} label={discipline ? `${t("game.choiceFace")} · ${labels.discipline(discipline)}` : t("game.choiceFace")} />
  ) : (
    <Die face={disciplineFace(dice.discipline)} size={size} tilt={-7} label={labels.discipline(dice.discipline)} />
  )

  const difficultyDie = !dice ? (
    <Die face={restFace()} size={size} tilt={5} />
  ) : dice.difficulty === "choose" ? (
    <Die face={choiceFace()} size={size} tilt={4} label={difficulty ? `${t("game.choiceFace")} · ${labels.difficulty(difficulty)}` : t("game.choiceFace")} />
  ) : (
    <Die face={difficultyFace(dice.difficulty, size)} size={size} tilt={5} label={labels.difficulty(dice.difficulty)} />
  )

  const tokens = holder && (
    <div className="flex justify-center gap-3">
      <Token small={compact} icon="monkey" label={t("game.token.monkey")} count={holder.monkeys} name={t("game.monkey", { n: holder.monkeys })} enabled={canMonkey} onUse={() => act({ type: "callMonkey" })} />
      <Token small={compact} icon="parachute" label={t("game.token.escape")} count={holder.escapes} name={t("game.escape", { n: holder.escapes })} enabled={canEscape} onUse={() => act({ type: "escape" })} />
    </div>
  )
  if (compact) return <div className={className}>{tokens}</div>
  return (
    <aside className={cn("flex flex-col items-center justify-between gap-8 py-3", className)} aria-label={t("game.dice")}>
      <div className="flex flex-col items-center gap-8">
        {disciplineDie}
        {difficultyDie}
      </div>
      {tokens}
    </aside>
  )
}

/** A casino token: the help, how many are left, and a red count. */
function Token({ icon, label, count, name, enabled, onUse, small }: { readonly icon: "monkey" | "parachute"; readonly label: string; readonly count: number; readonly name: string; readonly enabled: boolean; readonly onUse: () => void; readonly small: boolean }) {
  return (
    <button
      type="button"
      aria-label={name}
      disabled={!enabled}
      onClick={onUse}
      className={cn(
        "relative flex cursor-pointer flex-col items-center justify-center gap-1 rounded-full border-dashed border-brass bg-ivory font-bold text-ink shadow-[0_6px_0_var(--felt-night)] transition-[transform,box-shadow,opacity] duration-150 ease-ui active:translate-y-1 active:shadow-[0_2px_0_var(--felt-night)] disabled:cursor-default disabled:active:translate-y-0 [.light_&]:bg-white [.light_&]:shadow-[0_5px_0_#d6cdb2]",
        small ? "size-20 border-4 text-[10px]" : "size-[104px] border-[5px] text-[13px]",
        count === 0 && "opacity-45",
        count > 0 && !enabled && "opacity-80",
      )}
    >
      <GameIcon name={icon} className={small ? "size-7" : "size-10"} />
      <span>{label}</span>
      <b className={cn("absolute -top-1.5 -right-0.5 grid size-8 place-items-center rounded-full font-display text-base font-normal text-white", count === 0 ? "bg-felt-night" : "bg-card-red")}>{count}</b>
    </button>
  )
}
