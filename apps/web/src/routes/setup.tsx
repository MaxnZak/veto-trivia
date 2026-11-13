import {
  LOCALES,
  CHALLENGES,
  DEFAULT_RULES,
  DIFFICULTIES,
  DISCIPLINES,
  MAX_PLAYERS,
  PLAYER_NAME_MAX_LENGTH,
  PRESETS,
  SOLO_TARGETS,
  estimatedMinutes,
  personKey,
  presetOf,
  type Discipline,
  type HouseRules,
  type Tier,
} from "@vet-rounds/domain"
import { pileKey, startGame, type ChallengeChoice, type SetupError } from "@vet-rounds/engine"
import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router"
import { useState, type FormEvent } from "react"
import { Check, ChevronDown, History, Plus, TriangleAlert, WifiOff, X } from "lucide-react"
import { DisciplineIcon, GameIcon } from "@/components/game/game-icon"
import { Banner } from "@/components/ui/banner"
import { Button, FULL_ON_PHONE } from "@/components/ui/button"
import { FieldError, Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Panel } from "@/components/ui/panel"
import { Segmented } from "@/components/ui/segmented"
import { Stepper } from "@/components/ui/stepper"
import { useKnownNames } from "@/cpd/known-names"
import { useCards, type BankSource } from "@/game/cards"
import { useLabels } from "@/game/labels"
import { gameStore, useSavedGame } from "@/game/store"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"
import { useSession } from "@/lib/auth"
import { cn } from "cn"

export const Route = createFileRoute("/setup")({
  validateSearch: (search: Record<string, unknown>): { demo?: boolean } => (search["demo"] === true || search["demo"] === "true" ? { demo: true } : {}),
  component: Setup,
})

const TIERS: ReadonlyArray<Tier> = ["short", "standard", "marathon"]
const TIMERS: ReadonlyArray<HouseRules["timerSeconds"]> = [0, 30, 60, 90]
type Preset = ReturnType<typeof presetOf>

/** Prepare a game in three steps: the table, the game, the house rules (SPEC §3). */
function Setup() {
  const { t } = useI18n()
  const labels = useLabels()
  const session = useSession()
  const { demo } = Route.useSearch()
  const source: BankSource = demo ? "demo" : "full"
  const cards = useCards(source, demo === true || !!session)
  const saved = useSavedGame()
  const navigate = useNavigate()

  const [players, setPlayers] = useState<ReadonlyArray<string>>([])
  const [name, setName] = useState("")
  const [nameError, setNameError] = useState<MessageKey | null>(null)
  const [mode, setMode] = useState<"spread" | "solo">("spread")
  const [tier, setTier] = useState<Tier>("short")
  const [challengeId, setChallengeId] = useState("ch-short-1")
  const [soloDiscipline, setSoloDiscipline] = useState<Discipline>("cardio")
  const [soloTargetId, setSoloTargetId] = useState("solo-short")
  const [rules, setRules] = useState<HouseRules>(DEFAULT_RULES)
  const [startError, setStartError] = useState<SetupError | null>(null)
  // On a phone the house rules fold behind their preset, summed up on one line.
  const [rulesOpen, setRulesOpen] = useState(false)
  const atTable = new Set(players.map(personKey))
  const suggestions = useKnownNames(!demo && !!session).filter((n) => !atTable.has(personKey(n)))

  if (session === null && !demo) return <Navigate to="/" />

  const addPlayer = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    if (players.some((p) => personKey(p) === personKey(trimmed))) return setNameError("setup.duplicate")
    setPlayers([...players, trimmed])
    setName("")
    setNameError(null)
  }

  const challenge: ChallengeChoice = mode === "spread" ? { mode, challengeId } : { mode, discipline: soloDiscipline, targetId: soloTargetId }
  const disciplineCount = (d: Discipline) => DIFFICULTIES.reduce((n, diff) => n + (cards.data?.bank.byPile.get(pileKey(d, diff))?.length ?? 0), 0)
  const soloEmpty = mode === "solo" && cards.data !== undefined && disciplineCount(soloDiscipline) === 0
  const canStart = players.length > 0 && !!cards.data && cards.data.cards.length > 0 && !soloEmpty

  const start = () => {
    if (!cards.data) return
    const setup = { playerNames: players, rules, challenge }
    const result = startGame(setup, { bank: cards.data.bank, random: Math.random, now: Date.now() })
    if (!result.ok) return setStartError(result.error)
    gameStore.start({ source, setup, state: result.state })
    void navigate({ to: "/game" })
  }

  const setRule = <K extends keyof HouseRules>(key: K, value: HouseRules[K]) => setRules({ ...rules, [key]: value })
  const options = mode === "spread" ? CHALLENGES.filter((c) => c.tier === tier) : SOLO_TARGETS
  const preset = presetOf(rules)
  const chosen = options.find((c) => (mode === "spread" ? c.id === challengeId : c.id === soloTargetId))
  const resumable = saved && saved.state.phase !== "victory" && saved.state.phase !== "ended"

  return (
    <div className="flex flex-col gap-10">
      {demo && (
        <Banner icon={<GameIcon name="cardRandom" />}>{t("setup.demoNotice", { n: cards.data?.cards.length ?? 56 })}</Banner>
      )}
      {resumable && (
        <Banner
          tone="good"
          icon={<History />}
          actions={
            <Button size="sm" onClick={() => void navigate({ to: "/game" })}>
              {t("setup.resume")}
            </Button>
          }
        >
          {labels.challengeName(saved.state.challenge)} · {t("game.round", { n: saved.state.round })} · {saved.state.players.map((p) => p.name).join(", ")}
        </Banner>
      )}

      <section className="flex flex-col gap-4" aria-labelledby="setup-table">
        <h2 id="setup-table" className="text-[1.75rem]">
          {t("setup.table")}
        </h2>
        <form className="flex gap-3" onSubmit={addPlayer}>
          <Label htmlFor="player" className="sr-only">
            {t("setup.addPlayer")}
          </Label>
          <Input
            id="player"
            placeholder={players.length >= MAX_PLAYERS ? t("setup.tableFull") : t("setup.addPlayer")}
            maxLength={PLAYER_NAME_MAX_LENGTH}
            disabled={players.length >= MAX_PLAYERS}
            aria-invalid={nameError ? true : undefined}
            value={name}
            onChange={(e) => setName(e.target.value)}
            list={suggestions.length > 0 ? "known-players" : undefined}
            autoComplete="off"
          />
          {/* Names already on this practice's records, so one person keeps one name (SPEC D10). */}
          <datalist id="known-players">
            {suggestions.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <Button type="submit" variant="secondary" disabled={players.length >= MAX_PLAYERS}>
            <Plus />
            {t("setup.add")}
          </Button>
        </form>
        {nameError && <FieldError>{t(nameError)}</FieldError>}
        {players.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label={t("game.players")}>
            {players.map((p, i) => (
              <li key={personKey(p)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-ivory pr-1 pl-4 font-bold text-ink">
                {p}
                <button type="button" className="grid size-9 cursor-pointer place-items-center rounded-lg text-card-red hover:bg-ivory-raised" aria-label={t("setup.remove", { name: p })} onClick={() => setPlayers(players.filter((_, j) => j !== i))}>
                  <X className="size-[18px]" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted-foreground">{players.length === 1 ? t("setup.solo") : t("setup.playersHint", { n: players.length })}</p>
      </section>

      <section className="flex flex-col gap-5" aria-labelledby="setup-game">
        <h2 id="setup-game" className="text-[1.75rem]">
          {t("setup.game")}
        </h2>
        <div className="flex flex-col gap-5 sm:flex-row sm:flex-wrap sm:items-end sm:gap-8">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-muted-foreground">{t("setup.mode")}</span>
            <Segmented label={t("setup.mode")} value={mode} onChange={setMode} options={[{ value: "spread", label: t("setup.mode.spread") }, { value: "solo", label: t("setup.mode.solo") }]} />
          </div>
          {mode === "spread" && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold text-muted-foreground">{t("setup.length")}</span>
              <Segmented
                label={t("setup.length")}
                value={tier}
                onChange={(x) => {
                  setTier(x)
                  setChallengeId(CHALLENGES.find((c) => c.tier === x)?.id ?? challengeId)
                }}
                options={TIERS.map((x) => ({ value: x, label: t(`setup.tier.${x}` as MessageKey) }))}
              />
            </div>
          )}
        </div>

        {mode === "solo" && (
          <Panel className="flex flex-col gap-3">
            <span className="text-sm font-semibold text-muted-foreground">{t("setup.discipline")}</span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("setup.discipline")}>
              {DISCIPLINES.map((d) => (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={soloDiscipline === d}
                  onClick={() => setSoloDiscipline(d)}
                  className={cn("inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-ivory pr-3 pl-2 text-[15px] font-bold", soloDiscipline === d && "outline-[3px] outline-offset-[3px] outline-brass outline-solid")}
                  style={{ color: `var(--${d})` }}
                >
                  <DisciplineIcon discipline={d} className="size-[18px]" />
                  {labels.discipline(d)}
                  <span className="text-xs font-semibold text-[#5f5a4c] tabular-nums">{disciplineCount(d)}</span>
                </button>
              ))}
            </div>
            {soloEmpty && <FieldError>{t("setup.emptyDiscipline")}</FieldError>}
          </Panel>
        )}

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-muted-foreground">{t("setup.challenge")}</span>
          <div className="grid gap-4 md:grid-cols-3" role="radiogroup" aria-label={t("setup.challenge")}>
            {options.map((c) => {
              const selected = mode === "spread" ? challengeId === c.id : soloTargetId === c.id
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={cn(
                    "surface flex cursor-pointer flex-col gap-2 rounded-2xl p-5 text-left shadow-[0_5px_0_var(--felt-night)] transition-[outline-color] duration-150 ease-ui [.light_&]:border",
                    selected ? "outline-4 outline-offset-[3px] outline-brass outline-solid" : "outline-transparent",
                  )}
                  onClick={() => (mode === "spread" ? setChallengeId(c.id) : setSoloTargetId(c.id))}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-display text-[1.375rem] leading-tight text-heading">{labels.challengeName(c)}</span>
                    {selected && <Check className="mt-1 size-[18px] shrink-0 text-heading" />}
                  </span>
                  <span className="text-sm">{labels.challengeBlurb(c)}</span>
                  <span className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-1 text-sm font-bold">
                    {"goals" in c
                      ? c.goals.map((g) => (
                          <span key={g.discipline} className="inline-flex items-center gap-1" title={labels.discipline(g.discipline)}>
                            <DisciplineIcon discipline={g.discipline} className="size-4" label={labels.discipline(g.discipline)} />
                            {g.points}
                          </span>
                        ))
                      : (
                          <span className="inline-flex items-center gap-1">
                            <DisciplineIcon discipline={soloDiscipline} className="size-4" label={labels.discipline(soloDiscipline)} />
                            {c.points}
                          </span>
                        )}
                  </span>
                  <span className="text-sm text-muted-foreground">{t("setup.estimate", { q: c.estimatedQuestions, min: estimatedMinutes(c.estimatedQuestions) })}</span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-5" aria-labelledby="setup-rules">
        <h2 id="setup-rules" className="text-[1.75rem]">
          {t("setup.rules")}
        </h2>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-muted-foreground">{t("setup.preset")}</span>
          <Segmented<Preset>
            label={t("setup.preset")}
            value={preset}
            onChange={(p) => p !== "custom" && setRules({ ...rules, ...PRESETS[p] })}
            options={[...(Object.keys(PRESETS) as Array<keyof typeof PRESETS>).map((p) => ({ value: p, label: t(`setup.preset.${p}` as MessageKey) })), ...(preset === "custom" ? [{ value: "custom" as const, label: t("setup.preset.custom") }] : [])]}
          />
        </div>
        <Panel className="sm:hidden">
          <button type="button" className="flex w-full cursor-pointer items-center justify-between gap-3 text-left" aria-expanded={rulesOpen} aria-controls="house-rules" onClick={() => setRulesOpen((o) => !o)}>
            <span className="flex min-w-0 flex-col gap-1">
              <b>{t("setup.adjustRules")}</b>
              <span className="text-sm text-muted-foreground">
                {[
                  t("setup.rulesCounts", { monkeys: rules.monkeys, escapes: rules.escapes, streak: rules.streakLimit }),
                  rules.stealOnMiss ? t("setup.rulesSteal") : t("setup.rulesNoSteal"),
                  rules.timerSeconds > 0 ? t("setup.rulesTimer", { s: rules.timerSeconds }) : t("setup.rulesNoTimer"),
                  ...(rules.voiceAnswers ? [t("setup.rulesVoice")] : []),
                ].join(" · ")}
              </span>
            </span>
            <ChevronDown className={cn("size-5 shrink-0 transition-transform duration-150 ease-ui", rulesOpen && "rotate-180")} />
          </button>
        </Panel>
        <div id="house-rules" className={cn("grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3", !rulesOpen && "max-sm:hidden")}>
          {(["monkeys", "escapes", "streakLimit"] as const).map((key) => (
            <div key={key} className="flex flex-col gap-2">
              <span className="text-sm font-semibold text-muted-foreground">{t(`setup.rule.${key}` as MessageKey)}</span>
              <Stepper label={t(`setup.rule.${key}` as MessageKey)} fewerLabel={t("setup.fewer")} moreLabel={t("setup.more")} value={rules[key]} min={key === "streakLimit" ? 1 : 0} max={9} onChange={(v) => setRule(key, v)} />
            </div>
          ))}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-muted-foreground">{t("setup.rule.steal")}</span>
            <Segmented label={t("setup.rule.steal")} value={rules.stealOnMiss ? "on" : "off"} onChange={(v) => setRule("stealOnMiss", v === "on")} options={[{ value: "on", label: t("setup.on") }, { value: "off", label: t("setup.off") }]} />
          </div>
          <div className="flex flex-col gap-2 lg:col-span-2">
            <span className="text-sm font-semibold text-muted-foreground">{t("setup.rule.timer")}</span>
            <Segmented
              label={t("setup.rule.timer")}
              value={String(rules.timerSeconds)}
              onChange={(v) => setRule("timerSeconds", Number(v) as HouseRules["timerSeconds"])}
              options={TIMERS.map((x) => ({ value: String(x), label: x === 0 ? t("setup.off") : `${x} s` }))}
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-muted-foreground">{t("setup.rule.voice")}</span>
            <Segmented label={t("setup.rule.voice")} value={rules.voiceAnswers ? "on" : "off"} onChange={(v) => setRule("voiceAnswers", v === "on")} options={[{ value: "on", label: t("setup.on") }, { value: "off", label: t("setup.off") }]} />
          </div>
          {rules.voiceAnswers && (
            <div className="flex flex-col gap-2 lg:col-span-2">
              <span className="text-sm font-semibold text-muted-foreground">{t("setup.rule.voiceLanguage")}</span>
              <Segmented
                label={t("setup.rule.voiceLanguage")}
                value={rules.voiceLanguage}
                onChange={(v) => setRule("voiceLanguage", v)}
                options={[{ value: "auto" as const, label: t("setup.voiceAuto") }, ...LOCALES.map((l) => ({ value: l, label: l.toUpperCase() }))]}
              />
            </div>
          )}
        </div>
        {rules.voiceAnswers && (
          <p className={cn("max-w-2xl text-sm text-muted-foreground", !rulesOpen && "max-sm:hidden")}>
            {t("setup.rule.voiceHint")} {t("voice.privacy")}
          </p>
        )}
      </section>

      {cards.isError && (
        <Banner tone="error" role="alert" icon={<WifiOff />}>
          {t("setup.bankUnavailable")}
        </Banner>
      )}
      {startError && (
        <Banner tone="error" role="alert" icon={<TriangleAlert />}>
          {t("error.generic")}
        </Banner>
      )}
      {/* On a phone the summary and the start stay at the bottom of the screen, within the thumb's reach. */}
      <div className="h-24 sm:hidden" />
      <div className="flex flex-wrap items-center justify-between gap-4 border-t-2 pt-6 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:flex-col max-sm:items-stretch max-sm:gap-2 max-sm:border-t max-sm:bg-background max-sm:px-4 max-sm:pt-3 max-sm:pb-[max(24px,calc(env(safe-area-inset-bottom)+12px))]">
        <p className="text-muted-foreground max-sm:text-center max-sm:text-sm">
          {chosen ? `${labels.challengeName(chosen)} · ${t("setup.estimate", { q: chosen.estimatedQuestions, min: estimatedMinutes(chosen.estimatedQuestions) })}` : ""}
          {players.length > 0 ? ` · ${t("setup.summaryPlayers", { n: players.length })}` : ""}
        </p>
        <Button size="lg" className={FULL_ON_PHONE} disabled={!canStart} onClick={start}>
          {cards.isPending ? t("common.loading") : t("setup.start")}
        </Button>
      </div>
    </div>
  )
}
