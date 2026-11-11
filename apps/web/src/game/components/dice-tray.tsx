import { DIFFICULTIES, DISCIPLINES, type GameState } from "@vet-rounds/domain"
import { useState } from "react"
import { choiceFace, Die, difficultyFace, disciplineFace, restFace } from "@/components/game/die"
import { DisciplineIcon, GameIcon } from "@/components/game/game-icon"
import { useI18n } from "@/i18n"
import { cn } from "cn"
import type { Act } from "../act"
import { ROLL_MS } from "../cues"
import { throwPath } from "../throw-paths"
import { useLabels } from "../labels"

/*
 * The left of the table (Tapis): the dice as they fell, and the holder's
 * Monkey and Escape tokens. The tokens are the buttons themselves; they only
 * answer when the rules allow (SPEC JEU-30..41) and fade at zero.
 *
 * Dice thrown while the tray is on screen are really thrown (SPEC TRV-12, see
 * `Die`): they come in from the table, each on its own path, and the
 * discipline die comes to rest first, so the eye reads one result, then the
 * other. Dice already down when the tray appears, after a reload for
 * instance, just lie there.
 */

/** Three faces other than the one landed on, a different trio at each throw. */
const glimpsed = <T,>(faces: ReadonlyArray<T>, landed: unknown, throws: number): Array<T> => {
  const others = faces.filter((f) => f !== landed)
  return [0, 1, 2].map((i) => others[(throws + i) % others.length] as T)
}

export function DiceTray({ state, act, size = 112, compact = false, className }: { readonly state: GameState; readonly act: Act; readonly size?: number; /** Tokens only, smaller: on a phone the card's corners already say the discipline and the points. */ readonly compact?: boolean; readonly className?: string | undefined }) {
  const { t } = useI18n()
  const labels = useLabels()
  const { dice, discipline, difficulty } = state.turn
  // Count the throws seen from here: every throw puts dice on a table that had none (an Escape picks them up first).
  const down = dice !== null
  const [seen, setSeen] = useState({ down, throws: 0 })
  if (seen.down !== down) setSeen({ down, throws: down ? seen.throws + 1 : seen.throws })
  const throws = seen.down === down ? seen.throws : 0
  const rollOf = (die: keyof typeof ROLL_MS, faces: ReadonlyArray<React.ReactNode>) => (throws > 0 ? { roll: { ms: ROLL_MS[die], faces, from: throwPath(die, throws) } } : {})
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
    <Die key="discipline" face={restFace()} size={size} tilt={-4} />
  ) : dice.discipline === "choose" || dice.discipline === null ? (
    <Die key={`discipline-${throws}`} {...rollOf("discipline", glimpsed(DISCIPLINES, null, throws).map(disciplineFace))} face={choiceFace()} size={size} tilt={-6} label={discipline ? `${t("game.choiceFace")} · ${labels.discipline(discipline)}` : t("game.choiceFace")} />
  ) : (
    <Die key={`discipline-${throws}`} {...rollOf("discipline", glimpsed(DISCIPLINES, dice.discipline, throws).map(disciplineFace))} face={disciplineFace(dice.discipline)} size={size} tilt={-7} label={labels.discipline(dice.discipline)} />
  )

  const difficultyDie = !dice ? (
    <Die key="difficulty" face={restFace()} size={size} tilt={5} />
  ) : dice.difficulty === "choose" ? (
    <Die key={`difficulty-${throws}`} {...rollOf("difficulty", glimpsed(DIFFICULTIES, null, throws).map((f) => difficultyFace(f, size)))} face={choiceFace()} size={size} tilt={4} label={difficulty ? `${t("game.choiceFace")} · ${labels.difficulty(difficulty)}` : t("game.choiceFace")} />
  ) : (
    <Die key={`difficulty-${throws}`} {...rollOf("difficulty", glimpsed(DIFFICULTIES, dice.difficulty, throws).map((f) => difficultyFace(f, size)))} face={difficultyFace(dice.difficulty, size)} size={size} tilt={5} label={labels.difficulty(dice.difficulty)} />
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
