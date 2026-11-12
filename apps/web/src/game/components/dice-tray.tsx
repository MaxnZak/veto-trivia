import type { GameState } from "@vet-rounds/domain"
import { useEffect, useState } from "react"
import { Die, restFace, sideFace } from "@/components/game/die"
import { DisciplineIcon, GameIcon } from "@/components/game/game-icon"
import { useI18n } from "@/i18n"
import { cn } from "cn"
import type { Act } from "../act"
import { useDiceFaces } from "../dice-faces"
import { layDice, throwStyle, type ThrowStyle } from "../dice-loader"
import { flatMs, REST_TILT, throwOf, type DieName, type Throw } from "../throw"
import { useLabels } from "../labels"
import { useCompact } from "../use-compact"
import { DiceFlight } from "./dice-flight"

/*
 * The left of the table (Tapis): the dice as they fell, and the holder's
 * Monkey and Escape tokens. The tokens are the buttons themselves; they only
 * answer when the rules allow (SPEC JEU-30..41) and fade at zero.
 *
 * Dice thrown while the tray is on screen are really thrown (SPEC TRV-12):
 * rigid bodies tossed on the felt from the middle of the table (throw.ts),
 * drawn over it (`DiceFlight`) from straight above, as the table is, so that
 * at rest they are the flat dice here, which take their place. The discipline
 * die comes to rest first, so the eye reads one result, then the other.
 * three.js draws them; where WebGL is not to be had, or three.js not there
 * yet, cubes of CSS show the very same throw (dice-loader.ts says which).
 * Dice already down when the tray appears, after a reload for instance, just
 * lie there, as do dice thrown where motion is to be reduced.
 */

export function DiceTray({ state, act, size = 112, compact = false, shown, className }: { readonly state: GameState; readonly act: Act; readonly size?: number; /** Tokens only, smaller: on a phone the dice are thrown in the middle of the table (phone-table.tsx) and the tokens sit on the line of who plays. */ readonly compact?: boolean; /** How throws are shown, for the lab; the game leaves it to the device. */ readonly shown?: ThrowStyle | undefined; readonly className?: string | undefined }) {
  const { t } = useI18n()
  const labels = useLabels()
  const { dice } = state.turn
  // three.js is built for a tray that shows its dice: a phone has none (below `lg` it is hidden), its table asks for itself.
  const wide = !useCompact()
  useEffect(() => (!compact && wide ? layDice() : undefined), [compact, wide])
  // Count the throws seen from here: every throw puts dice on a table that had none (an Escape picks them up first).
  const down = dice !== null
  const [seen, setSeen] = useState<{ readonly down: boolean; readonly throws: number; readonly plan: Throw | null; readonly style: ThrowStyle }>({ down, throws: 0, plan: null, style: "still" })
  // A throw is planned here, once, for the dice just fallen, and shown by whatever can draw it at that moment.
  if (seen.down !== down) {
    const style = shown ?? throwStyle()
    setSeen({ down, throws: down ? seen.throws + 1 : seen.throws, plan: down && !compact && style !== "still" ? throwOf(state) : null, style })
  }
  const throws = seen.down === down ? seen.throws : 0
  const plan = seen.down === down ? seen.plan : null
  const flat = plan ? flatMs(plan) : 0
  // Its name appears as the die stops, each die's in its turn.
  const thrown = (die: DieName) => {
    const flight = plan?.[die]
    return flight ? { flown: { restMs: flight.restMs, flatMs: flat } } : {}
  }
  // Which other faces the cubes show goes by the throw itself (how long it lasts is as good a number as any).
  const { landed, sides, names } = useDiceFaces(state, plan?.difficulty.count ?? 0)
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
  ) : (
    // A one-discipline game never gets here with a null face; it reads as "choose" if it did.
    <Die
      key={`discipline-${throws}`}
      {...thrown("discipline")}
      face={sideFace(landed.discipline, size)}
      size={size}
      tilt={REST_TILT.discipline}
      label={names.discipline}
    />
  )

  const difficultyDie = !dice ? (
    <Die key="difficulty" face={restFace()} size={size} tilt={5} />
  ) : (
    <Die
      key={`difficulty-${throws}`}
      {...thrown("difficulty")}
      face={sideFace(landed.difficulty, size)}
      size={size}
      tilt={REST_TILT.difficulty}
      label={names.difficulty}
    />
  )

  const tokens = holder && (
    <div className={cn("flex justify-center", compact ? "gap-2.5" : "gap-3")}>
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
        {plan && seen.style !== "still" && <DiceFlight key={throws} plan={plan} sides={sides} size={size} shown={seen.style} />}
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
        "relative flex shrink-0 cursor-pointer flex-col items-center justify-center rounded-full border-dashed border-brass bg-ivory font-bold text-ink transition-[transform,box-shadow,opacity] duration-150 ease-ui disabled:cursor-default disabled:active:translate-y-0 [.light_&]:bg-white",
        small
          ? "size-16 gap-0.5 border-[3px] text-[8.5px] tracking-[-0.01em] shadow-[0_4px_0_var(--felt-night)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--felt-night)] [.light_&]:shadow-[0_4px_0_#d6cdb2]"
          : "size-[104px] gap-1 border-[5px] text-[13px] shadow-[0_6px_0_var(--felt-night)] active:translate-y-1 active:shadow-[0_2px_0_var(--felt-night)] [.light_&]:shadow-[0_5px_0_#d6cdb2]",
        count === 0 && "opacity-45",
        count > 0 && !enabled && "opacity-80",
      )}
    >
      <GameIcon name={icon} className={small ? "size-6" : "size-10"} />
      <span>{label}</span>
      <b className={cn("absolute grid place-items-center rounded-full font-display font-normal text-white", small ? "-top-1.5 -right-1 size-6 text-[13px]" : "-top-1.5 -right-0.5 size-8 text-base", count === 0 ? "bg-felt-night" : "bg-card-red")}>{count}</b>
    </button>
  )
}
