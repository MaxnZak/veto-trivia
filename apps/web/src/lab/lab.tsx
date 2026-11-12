import { DIFFICULTIES, DISCIPLINES, type DifficultyFace, type DisciplineFace, type GameState } from "@vet-rounds/domain"
import { makeIndex } from "@vet-rounds/judge"
import { Dices, Pause, Play, StepBack, StepForward } from "lucide-react"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { flushSync } from "react-dom"
import { Deck, GAME_SHUFFLE, SHUFFLES, type Shuffle } from "@/components/game/deck"
import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/input"
import { Panel } from "@/components/ui/panel"
import { Segmented } from "@/components/ui/segmented"
import { DiceTray } from "@/game/components/dice-tray"
import { PhoneTable } from "@/game/components/phone-table"
import { GAME_CARD, QuestionPanel, TurnStrip } from "@/game/components/question"
import { SoundToggle } from "@/game/components/sound-toggle"
import { cuesFor } from "@/game/cues"
import { diceSettled, diceStatus, diceUnavailableReason, throwStyle, watchDice, type DiceStatus, type ThrowStyle } from "@/game/dice-loader"
import { useLabels } from "@/game/labels"
import { CLEARS, GAME_CLEAR, type Clear } from "@/game/phone-sequence"
import { playSound } from "@/game/sound"
import { ROW } from "@/game/throw"
import { useCompact } from "@/game/use-compact"
import { setTheme, useTheme } from "@/lib/theme"
import { cn } from "cn"
import { FRAME_MS, stepBy, usePlayback } from "./playback"
import { chosen, drawn, LAB_CARDS, labTable, thrown, type Wanted } from "./table"

/*
 * The animation lab (SPEC TRV-12), at /lab: the dice throw, the shuffle and
 * the card flip, replayed at will and in slow motion. It draws the game's own
 * components (DiceTray, Deck, QuestionPanel) on the game's own grid, fed by a
 * real engine game, and plays the game's sounds: what is polished here is
 * polished in the game. Nothing in the game links to it.
 *
 * Its words are in French only, here and not in the i18n catalogue: it is a
 * workbench for the product owner, not a screen of the product.
 */
const TEXT = {
  title: "Atelier des animations",
  lead: "Les dés, le mélange et la carte du jeu, à rejouer au ralenti. Ce qui est réglé ici l'est dans le jeu.",
  speed: "Vitesse",
  pause: "Pause",
  resume: "Reprendre",
  back: "Image précédente",
  forward: "Image suivante",
  motion: "Mouvement",
  moving: "Animé",
  still: "Réduit",
  theme: "Thème",
  felt: "Tapis",
  light: "Clair",
  frame: "Cadre",
  screen: "Écran",
  phone: "Téléphone (390 px)",
  sound: "Son",
  dice: "Dés",
  diceShown: "Rendu des dés",
  three: "three.js",
  css: "CSS (secours)",
  sameThrow: { three: "Même lancer en three.js", css: "Même lancer en CSS" },
  both: "Deux dés",
  one: "Un dé",
  discipline: "Discipline",
  difficulty: "Difficulté",
  random: "Au hasard",
  choose: "Au choix",
  throwDice: "Lancer",
  shuffle: "Mélanger à nouveau",
  shuffleKind: "Mélange",
  shuffles: { riffle: "Riffle (actuel)", bridge: "Riffle et pont", wash: "Étalé", overhand: "À la main" } satisfies Record<Shuffle, string>,
  flip: "Retourner la carte",
  putBack: "Reposer la carte",
  // What the dice are drawn with: where the loading of three.js is, then what the last throw was really shown with.
  loading: { idle: "", loading: "three.js en chargement…", ready: "three.js prêt.", unavailable: "three.js indisponible, dé CSS." } satisfies Record<DiceStatus, string>,
  waiting: "Le lancer part dès que three.js est chargé…",
  lastThrow: "Dernier lancer :",
  played: { three: "three.js", css: "CSS", still: "aucun (mouvement réduit)" } satisfies Record<ThrowStyle, string>,
  cssUnasked: "(three.js indisponible)",
  clear: "Débarras",
  clears: { swept: "Balayés", corners: "Dans les coins" } satisfies Record<Clear, string>,
  clearOnPhone: "Sur un téléphone seulement : les dés sont lancés à la place de la carte, puis lui laissent la place.",
  choosing: "Le joueur choisit…",
} as const

const SPEEDS = ["1", "0.5", "0.25", "0.1"] as const
/** The cause, in words: the system asks for less motion, the browser has no WebGL 2, refuses it, or three.js failed to start. */
const whyUnavailable = (reason: string | null): string =>
  reason === "motion"
    ? "Cause : le système demande de réduire les animations (Réglages > Accessibilité > Affichage)."
    : reason === "no-webgl2"
      ? "Cause : ce navigateur n’a pas WebGL 2."
      : reason === "webgl2-refused"
        ? "Cause : le navigateur refuse WebGL 2 (accélération matérielle désactivée ?)."
        : reason?.startsWith("start: ")
          ? `Cause : three.js n’a pas démarré (${reason.slice(7)}).`
          : ""

const systemStill = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches

/** A control and its name. */
function Field({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-muted-foreground">{label}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

/** `framed`: this is the copy shown inside the phone frame, which is the table alone. */
export function Lab({ framed = false }: { readonly framed?: boolean }) {
  const [frame, setFrame] = useState<"screen" | "phone">("screen")
  if (framed) return <LabTable />
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-[2.25rem]">{TEXT.title}</h1>
          <p className="max-w-[640px] text-muted-foreground">{TEXT.lead}</p>
        </div>
        <Field label={TEXT.frame}>
          <Segmented size="sm" label={TEXT.frame} value={frame} onChange={setFrame} options={[{ value: "screen", label: TEXT.screen }, { value: "phone", label: TEXT.phone }]} />
        </Field>
      </div>
      {frame === "phone" ? (
        // A real 390 px viewport, so the game's phone layout applies, not a squeezed desktop one.
        <iframe title={TEXT.phone} src="/lab?frame=phone" className="mx-auto box-content h-[844px] w-[390px] max-w-full rounded-[2rem] border-4 border-brass" />
      ) : (
        <LabTable />
      )}
    </div>
  )
}

function LabTable() {
  const labels = useLabels()
  const theme = useTheme()
  const stage = useRef<HTMLDivElement>(null)
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>("1")
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [dice, setDice] = useState<"both" | "one">("both")
  const [want, setWant] = useState<Wanted>({ discipline: "random", difficulty: "random" })
  const [table, setTable] = useState<GameState>(() => labTable("both"))
  // The card: the pack (shuffled when `shuffle`) or the question turned over; a new `n` replays it.
  const [card, setCard] = useState({ face: false, shuffle: true, n: 0 })
  const question = useMemo(() => drawn(), [])
  const index = useMemo(() => makeIndex([]), [])
  const [renderer, setRenderer] = useState<"three" | "css">("three")
  const [shuffle, setShuffle] = useState<Shuffle>(GAME_SHUFFLE)
  // A phone throws its dice where the card lies, then clears them away (PhoneTable): one of two ways.
  const compact = useCompact()
  const [clear, setClear] = useState<Clear>(GAME_CLEAR)
  // The dice of a phone are cleared away by themselves, later: drawing the lab again then puts the new animations on its clock (usePlayback).
  const [, setStage] = useState("none")
  // three.js takes a moment to arrive, and a throw made before it has is the CSS die's: the lab says where it is.
  const loading = useSyncExternalStore(watchDice, diceStatus, diceStatus)
  const [played, setPlayed] = useState<ThrowStyle | null>(null)
  const [waiting, setWaiting] = useState(false)
  // The last throw, to be shown again by the other renderer: the same table gives the same planned throw (throw.ts).
  const last = useRef<{ readonly before: GameState; readonly after: GameState } | null>(null)
  const rate = Number(speed)
  const still = reduced || systemStill()
  // How this throw is shown: as the game would on this device, unless the CSS die is asked for.
  const shown = (by = renderer) => (still ? "still" : throwStyle(by))
  usePlayback(stage, rate, paused)

  /** Sounds keep step with the picture: later when it is slowed down, none while it is held on a frame. */
  const sound = (cue: Parameters<typeof playSound>[0], delayMs = 0) => {
    if (!paused) playSound(cue, delayMs / rate)
  }
  /** `again`: the last throw once more, drawn `by` the other renderer, to compare the two. */
  const throwNow = (again?: "three" | "css") => {
    // The dice are picked up, then thrown: the tray animates dice that land on an empty table.
    const before = (again && last.current?.before) || labTable(dice)
    const after = (again && last.current?.after) || thrown(before, want)
    last.current = { before, after }
    const by = shown(again ?? renderer)
    flushSync(() => {
      if (again) setRenderer(again)
      // On a phone the dice take the card's place: a pack still being shuffled there is squared first.
      if (compact) setCard((c) => (c.shuffle ? { ...c, shuffle: false } : c))
      setTable(before)
      setPlayed(by)
      setWaiting(false)
    })
    setTable(after)
    for (const { cue, delayMs } of cuesFor(before, after, { type: "roll" }, by, compact ? ROW : undefined).sounds) sound(cue, delayMs)
  }
  // Nobody plays here: a "choose" face gets its choice by itself, a moment after the dice have stopped, as a player's would come.
  const choosing = table.phase === "chooseDiscipline" || table.phase === "chooseDifficulty"
  useEffect(() => {
    if (!choosing || paused) return
    const timer = setTimeout(() => setTable(chosen), 2400 / rate)
    return () => clearTimeout(timer)
  }, [choosing, paused, rate, table])
  const throwDice = () => {
    // The game would throw the CSS die meanwhile. Here three.js was asked for: the throw waits for it.
    if (renderer === "three" && !still && diceStatus() === "loading") {
      setWaiting(true)
      void diceSettled().then(() => throwNow())
    } else throwNow()
  }
  const turnOver = () => {
    setCard((c) => ({ face: true, shuffle: false, n: c.n + 1 }))
    sound("draw")
  }
  const sample = question.turn.card ? LAB_CARDS.get(question.turn.card.id) : undefined

  return (
    <div ref={stage} className={cn("grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[248px_minmax(0,1fr)_328px]", still && "motion-still")}>
      {/* The game's grid (routes/game.tsx): the tray, the card, and the controls where the players are. */}
      {!compact && <DiceTray state={table} act={() => undefined} shown={shown()} className="hidden lg:flex" />}
      <PhoneTable state={table} clear={clear} shown={shown()} onStage={setStage} className="flex min-w-0 flex-col items-center gap-4">
        {compact && choosing ? (
          // Where the game lays the choices out, under the dice.
          <p className="text-muted-foreground">{TEXT.choosing}</p>
        ) : card.face && sample ? (
          <QuestionPanel key={card.n} state={question} card={sample} act={() => undefined} index={index} flip />
        ) : (
          <section className="flex w-full flex-col items-center gap-4">
            <TurnStrip state={question} />
            <Deck key={card.n} shuffle={card.shuffle} variant={shuffle} className={GAME_CARD} />
          </section>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" onClick={throwDice}>
            <Dices />
            {TEXT.throwDice}
          </Button>
          <Button variant="secondary" onClick={() => setCard((c) => ({ face: false, shuffle: true, n: c.n + 1 }))}>
            {TEXT.shuffle}
          </Button>
          {card.face ? (
            <Button variant="secondary" onClick={() => setCard((c) => ({ face: false, shuffle: false, n: c.n + 1 }))}>
              {TEXT.putBack}
            </Button>
          ) : (
            <Button variant="secondary" onClick={turnOver}>
              {TEXT.flip}
            </Button>
          )}
        </div>
        <DiceTray compact state={table} act={() => undefined} className="lg:hidden" />
      </PhoneTable>
      <Panel className="flex flex-col gap-4">
        <Field label={TEXT.speed}>
          <Segmented size="sm" label={TEXT.speed} value={speed} onChange={setSpeed} options={SPEEDS.map((s) => ({ value: s, label: `${s.replace(".", ",")}×` }))} />
          <Button size="icon-sm" variant="outline" aria-label={paused ? TEXT.resume : TEXT.pause} title={paused ? TEXT.resume : TEXT.pause} onClick={() => setPaused(!paused)}>
            {paused ? <Play /> : <Pause />}
          </Button>
          <Button size="icon-sm" variant="outline" aria-label={TEXT.back} title={TEXT.back} disabled={!paused} onClick={() => stepBy(stage, -FRAME_MS)}>
            <StepBack />
          </Button>
          <Button size="icon-sm" variant="outline" aria-label={TEXT.forward} title={TEXT.forward} disabled={!paused} onClick={() => stepBy(stage, FRAME_MS)}>
            <StepForward />
          </Button>
        </Field>
        <Field label={TEXT.motion}>
          <Segmented size="sm" label={TEXT.motion} value={reduced ? "still" : "moving"} onChange={(v) => setReduced(v === "still")} options={[{ value: "moving", label: TEXT.moving }, { value: "still", label: TEXT.still }]} />
        </Field>
        <Field label={TEXT.theme}>
          <Segmented size="sm" label={TEXT.theme} value={theme} onChange={setTheme} options={[{ value: "felt", label: TEXT.felt }, { value: "light", label: TEXT.light }]} />
        </Field>
        <Field label={TEXT.sound}>
          <SoundToggle />
        </Field>
        <Field label={TEXT.dice}>
          <Segmented
            size="sm"
            label={TEXT.dice}
            value={dice}
            onChange={(v) => {
              setDice(v)
              setTable(labTable(v))
            }}
            options={[{ value: "both", label: TEXT.both }, { value: "one", label: TEXT.one }]}
          />
        </Field>
        <Field label={TEXT.shuffleKind}>
          <Select
            aria-label={TEXT.shuffleKind}
            value={shuffle}
            onChange={(e) => {
              // Choosing a shuffle plays it.
              setShuffle(e.target.value as Shuffle)
              setCard((c) => ({ face: false, shuffle: true, n: c.n + 1 }))
            }}
          >
            {SHUFFLES.map((kind) => (
              <option key={kind} value={kind}>
                {TEXT.shuffles[kind]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={TEXT.clear}>
          <Segmented size="sm" label={TEXT.clear} value={clear} onChange={setClear} options={CLEARS.map((kind) => ({ value: kind, label: TEXT.clears[kind] }))} />
          <p className="w-full text-sm text-muted-foreground">{TEXT.clearOnPhone}</p>
        </Field>
        <Field label={TEXT.diceShown}>
          <Segmented size="sm" label={TEXT.diceShown} value={renderer} onChange={setRenderer} options={[{ value: "three", label: TEXT.three }, { value: "css", label: TEXT.css }]} />
          <Button size="sm" variant="secondary" disabled={!played || waiting} onClick={() => throwNow(renderer === "three" ? "css" : "three")}>
            {TEXT.sameThrow[renderer === "three" ? "css" : "three"]}
          </Button>
          <p role="status" className="w-full text-sm text-muted-foreground">
            {waiting ? TEXT.waiting : TEXT.loading[loading]}
            {loading === "unavailable" && ` ${whyUnavailable(diceUnavailableReason())}`}
            {played && !waiting && (
              <>
                {" "}
                {TEXT.lastThrow} <b className="text-foreground">{TEXT.played[played]}</b>
                {played === "css" && renderer === "three" && ` ${TEXT.cssUnasked}`}
              </>
            )}
          </p>
        </Field>
        {dice === "both" && (
          <Field label={TEXT.discipline}>
            <Select aria-label={TEXT.discipline} value={want.discipline} onChange={(e) => setWant({ ...want, discipline: e.target.value as DisciplineFace | "random" })}>
              <option value="random">{TEXT.random}</option>
              {DISCIPLINES.map((d) => (
                <option key={d} value={d}>
                  {labels.discipline(d)}
                </option>
              ))}
              <option value="choose">{TEXT.choose}</option>
            </Select>
          </Field>
        )}
        <Field label={TEXT.difficulty}>
          <Select aria-label={TEXT.difficulty} value={want.difficulty} onChange={(e) => setWant({ ...want, difficulty: e.target.value as DifficultyFace | "random" })}>
            <option value="random">{TEXT.random}</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {labels.difficulty(d)}
              </option>
            ))}
            <option value="choose">{TEXT.choose}</option>
          </Select>
        </Field>
      </Panel>
    </div>
  )
}
