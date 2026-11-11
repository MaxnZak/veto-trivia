import type { GameState } from "@vet-rounds/domain"
import { DIFFICULTY_DIE, DISCIPLINE_DIE } from "@vet-rounds/engine"
import { useEffect, useMemo, useRef, useState } from "react"
import { Die, restFace, sideFace, type DieSide } from "@/components/game/die"
import { DisciplineIcon, GameIcon } from "@/components/game/game-icon"
import { useI18n } from "@/i18n"
import { cn } from "cn"
import type { Act } from "../act"
import { ROLL_MS } from "../cues"
import { layDice, throwStyle, type ThrowStyle } from "../dice-loader"
import { aboveMs, endMs, HANDOVER_MS, REST_TILT, throwOf, type DieName, type Throw } from "../throw"
import { throwPath } from "../throw-paths"
import { useLabels } from "../labels"
import { DiceFlight } from "./dice-flight"

/*
 * The left of the table (Tapis): the dice as they fell, and the holder's
 * Monkey and Escape tokens. The tokens are the buttons themselves; they only
 * answer when the rules allow (SPEC JEU-30..41) and fade at zero.
 *
 * Dice thrown while the tray is on screen are really thrown (SPEC TRV-12):
 * rigid bodies tossed on the felt from the middle of the table (throw.ts),
 * drawn by three.js (`DiceFlight`) as a player sees them across the felt,
 * then from straight above, where they hand over to the flat dice here. The discipline die comes to rest first, so the eye reads one result,
 * then the other. Where WebGL is not to be had, the CSS cube of `Die` is
 * thrown instead (dice-loader.ts says which). Dice already down when the tray
 * appears, after a reload for instance, just lie there.
 */

/** How long before the eye is straight above the dice their names may appear: by then it leans too little to matter. */
const NAME_LEAD_MS = 200

/**
 * The five other faces of the cube, from the real faces of that die (SPEC
 * §4.2) once the landed one is taken out: each different face first, then the
 * doubles ("choose" is on a die more than once). A die with more than five
 * different ones left shows another hand at each throw.
 */
const otherFaces = <T,>(die: ReadonlyArray<T>, landed: T, throws: number): Array<T> => {
  const rest = die.filter((_, i) => i !== die.indexOf(landed))
  const distinct = [...new Set(rest)]
  const doubles = rest.filter((f, i) => rest.indexOf(f) !== i)
  if (distinct.length < 5) return [...distinct, ...doubles].slice(0, 5)
  return [0, 1, 2, 3, 4].map((i) => distinct[(throws + i) % distinct.length] as T)
}

export function DiceTray({ state, act, size = 112, compact = false, shown, className }: { readonly state: GameState; readonly act: Act; readonly size?: number; /** Tokens only, smaller: on a phone the card's corners already say the discipline and the points. */ readonly compact?: boolean; /** How throws are shown, for the lab; the game leaves it to the device. */ readonly shown?: ThrowStyle | undefined; readonly className?: string | undefined }) {
  const { t } = useI18n()
  const labels = useLabels()
  const { dice, discipline, difficulty } = state.turn
  // three.js is fetched when a tray that shows its dice is on screen (a phone hides it), and given back when it is not.
  const tray = useRef<HTMLElement>(null)
  useEffect(() => {
    let leave: (() => void) | null = null
    const sync = () => {
      const seen = !!tray.current && getComputedStyle(tray.current).display !== "none"
      if (seen && !leave) leave = layDice()
      else if (!seen && leave) {
        leave()
        leave = null
      }
    }
    sync()
    window.addEventListener("resize", sync)
    return () => {
      window.removeEventListener("resize", sync)
      leave?.()
    }
  }, [])
  // Count the throws seen from here: every throw puts dice on a table that had none (an Escape picks them up first).
  const down = dice !== null
  const [seen, setSeen] = useState<{ readonly down: boolean; readonly throws: number; readonly plan: Throw | null }>({ down, throws: 0, plan: null })
  // A throw: really thrown if three.js is there to draw it, and then planned here, once, for the dice just fallen.
  if (seen.down !== down) setSeen({ down, throws: down ? seen.throws + 1 : seen.throws, plan: down && !compact && (shown ?? throwStyle()) === "three" ? throwOf(state) : null })
  const throws = seen.down === down ? seen.throws : 0
  const plan = seen.down === down ? seen.plan : null
  const end = plan ? endMs(plan) : 0
  const thrown = (die: DieName, others: ReadonlyArray<DieSide>) => {
    const flight = plan?.[die]
    // Its name waits for the die to stop, and for the eye to be nearly above it: seen from the side of the table, a die hides the felt its name is written on.
    if (flight && plan) return { flown: { restMs: Math.max(flight.restMs, aboveMs(plan) - NAME_LEAD_MS), endMs: end, fadeMs: HANDOVER_MS } }
    return throws > 0 ? { roll: { ms: ROLL_MS[die], faces: others.map((side) => sideFace(side, size)), from: throwPath(die, throws) } } : {}
  }
  const landed = { discipline: dice?.discipline ?? "choose", difficulty: dice?.difficulty ?? "choose" } as const
  // The six faces of each die thrown, the landed one first.
  const sides = useMemo(
    () => ({ discipline: [landed.discipline, ...otherFaces(DISCIPLINE_DIE, landed.discipline, throws)], difficulty: [landed.difficulty, ...otherFaces(DIFFICULTY_DIE, landed.difficulty, throws)] }),
    [landed.discipline, landed.difficulty, throws],
  )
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
      {...thrown("discipline", sides.discipline.slice(1))}
      face={sideFace(landed.discipline, size)}
      size={size}
      tilt={REST_TILT.discipline}
      label={dice.discipline === "choose" || dice.discipline === null ? (discipline ? `${t("game.choiceFace")} · ${labels.discipline(discipline)}` : t("game.choiceFace")) : labels.discipline(dice.discipline)}
    />
  )

  const difficultyDie = !dice ? (
    <Die key="difficulty" face={restFace()} size={size} tilt={5} />
  ) : (
    <Die
      key={`difficulty-${throws}`}
      {...thrown("difficulty", sides.difficulty.slice(1))}
      face={sideFace(landed.difficulty, size)}
      size={size}
      tilt={REST_TILT.difficulty}
      label={dice.difficulty === "choose" ? (difficulty ? `${t("game.choiceFace")} · ${labels.difficulty(difficulty)}` : t("game.choiceFace")) : labels.difficulty(dice.difficulty)}
    />
  )

  const tokens = holder && (
    <div className="flex justify-center gap-3">
      <Token small={compact} icon="monkey" label={t("game.token.monkey")} count={holder.monkeys} name={t("game.monkey", { n: holder.monkeys })} enabled={canMonkey} onUse={() => act({ type: "callMonkey" })} />
      <Token small={compact} icon="parachute" label={t("game.token.escape")} count={holder.escapes} name={t("game.escape", { n: holder.escapes })} enabled={canEscape} onUse={() => act({ type: "escape" })} />
    </div>
  )
  if (compact) return <div className={className}>{tokens}</div>
  return (
    <aside ref={tray} className={cn("flex flex-col items-center justify-between gap-8 py-3", className)} aria-label={t("game.dice")}>
      <div className="flex flex-col items-center gap-8">
        {disciplineDie}
        {difficultyDie}
        {plan && <DiceFlight key={throws} plan={plan} sides={sides} size={size} />}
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
