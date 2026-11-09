import {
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
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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
  const stepper = (key: "monkeys" | "escapes" | "streakLimit", min: number) => (
    <div className="flex items-center gap-2" role="group" aria-label={t(`setup.rule.${key}` as MessageKey)}>
      <Button size="sm" variant="outline" aria-label={t("setup.fewer")} disabled={rules[key] <= min} onClick={() => setRule(key, rules[key] - 1)}>
        −
      </Button>
      <span className="w-6 text-center tabular-nums">{rules[key]}</span>
      <Button size="sm" variant="outline" aria-label={t("setup.more")} disabled={rules[key] >= 9} onClick={() => setRule(key, rules[key] + 1)}>
        +
      </Button>
    </div>
  )

  const options = mode === "spread" ? CHALLENGES.filter((c) => c.tier === tier) : SOLO_TARGETS
  const preset = presetOf(rules)

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      {demo && <p className="rounded-md border p-3 text-sm">{t("setup.demoNotice", { n: cards.data?.cards.length ?? 56 })}</p>}
      {saved && saved.state.phase !== "victory" && saved.state.phase !== "ended" && (
        <Button variant="secondary" onClick={() => void navigate({ to: "/game" })}>
          {t("setup.resume")}
        </Button>
      )}

      <Card>
        <CardHeader>
          <CardTitle>1 · {t("setup.table")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <form className="flex gap-2" onSubmit={addPlayer}>
            <Label htmlFor="player" className="sr-only">
              {t("setup.addPlayer")}
            </Label>
            <Input
              id="player"
              placeholder={players.length >= MAX_PLAYERS ? t("setup.tableFull") : t("setup.addPlayer")}
              maxLength={PLAYER_NAME_MAX_LENGTH}
              disabled={players.length >= MAX_PLAYERS}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit" disabled={players.length >= MAX_PLAYERS}>
              {t("setup.add")}
            </Button>
          </form>
          {nameError && <p className="text-sm text-destructive">{t(nameError)}</p>}
          <ul className="flex flex-wrap gap-2" aria-label={t("game.players")}>
            {players.map((p, i) => (
              <li key={personKey(p)} className="flex items-center gap-1 rounded-full border py-1 pl-3 pr-1">
                {p}
                <Button size="sm" variant="ghost" aria-label={t("setup.remove", { name: p })} onClick={() => setPlayers(players.filter((_, j) => j !== i))}>
                  ×
                </Button>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{players.length === 1 ? t("setup.solo") : t("setup.playersHint", { n: players.length })}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2 · {t("setup.game")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex gap-2" role="group" aria-label={t("setup.mode")}>
            {(["spread", "solo"] as const).map((m) => (
              <Button key={m} variant={mode === m ? "default" : "outline"} aria-pressed={mode === m} onClick={() => setMode(m)}>
                {t(m === "spread" ? "setup.mode.spread" : "setup.mode.solo")}
              </Button>
            ))}
          </div>
          {mode === "spread" ? (
            <div className="flex gap-2" role="group" aria-label={t("setup.length")}>
              {TIERS.map((x) => (
                <Button
                  key={x}
                  size="sm"
                  variant={tier === x ? "secondary" : "ghost"}
                  aria-pressed={tier === x}
                  onClick={() => {
                    setTier(x)
                    setChallengeId(CHALLENGES.find((c) => c.tier === x)?.id ?? challengeId)
                  }}
                >
                  {t(`setup.tier.${x}` as MessageKey)}
                </Button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={t("setup.discipline")}>
              {DISCIPLINES.map((d) => (
                <Button key={d} size="sm" variant={soloDiscipline === d ? "default" : "outline"} aria-pressed={soloDiscipline === d} onClick={() => setSoloDiscipline(d)}>
                  {labels.discipline(d)} <span className="text-xs opacity-70">{disciplineCount(d)}</span>
                </Button>
              ))}
            </div>
          )}
          <div className="grid gap-2" role="radiogroup" aria-label={t("setup.challenge")}>
            {options.map((c) => {
              const selected = mode === "spread" ? challengeId === c.id : soloTargetId === c.id
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={cn("rounded-md border p-3 text-left", selected && "border-primary bg-accent")}
                  onClick={() => (mode === "spread" ? setChallengeId(c.id) : setSoloTargetId(c.id))}
                >
                  <div className="flex justify-between font-medium">
                    <span>{labels.challengeName(c)}</span>
                    <span className="text-sm text-muted-foreground">{t("setup.estimate", { q: c.estimatedQuestions, min: estimatedMinutes(c.estimatedQuestions) })}</span>
                  </div>
                  <div className="text-sm text-muted-foreground">{labels.challengeBlurb(c)}</div>
                  <div className="mt-1 text-xs">
                    {"goals" in c
                      ? c.goals.map((g) => `${labels.discipline(g.discipline)} ${g.points}`).join(" · ")
                      : `${labels.discipline(soloDiscipline)} ${c.points}`}
                  </div>
                </button>
              )
            })}
          </div>
          {soloEmpty && <p className="text-sm text-destructive">{t("setup.emptyDiscipline")}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3 · {t("setup.rules")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("setup.preset")}>
            {(Object.keys(PRESETS) as Array<keyof typeof PRESETS>).map((p) => (
              <Button key={p} size="sm" variant={preset === p ? "default" : "outline"} aria-pressed={preset === p} onClick={() => setRules({ ...rules, ...PRESETS[p] })}>
                {t(`setup.preset.${p}` as MessageKey)}
              </Button>
            ))}
            {preset === "custom" && <span className="self-center text-sm text-muted-foreground">{t("setup.preset.custom")}</span>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["monkeys", "escapes", "streakLimit"] as const).map((key) => (
              <div key={key} className="flex items-center justify-between gap-2">
                <span>{t(`setup.rule.${key}` as MessageKey)}</span>
                {stepper(key, key === "streakLimit" ? 1 : 0)}
              </div>
            ))}
            <div className="flex items-center justify-between gap-2">
              <span>{t("setup.rule.steal")}</span>
              <Button size="sm" variant="outline" aria-pressed={rules.stealOnMiss} onClick={() => setRule("stealOnMiss", !rules.stealOnMiss)}>
                {t(rules.stealOnMiss ? "setup.on" : "setup.off")}
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2 sm:col-span-2">
              <span>{t("setup.rule.timer")}</span>
              <div className="flex gap-1" role="group" aria-label={t("setup.rule.timer")}>
                {TIMERS.map((s) => (
                  <Button key={s} size="sm" variant={rules.timerSeconds === s ? "default" : "outline"} aria-pressed={rules.timerSeconds === s} onClick={() => setRule("timerSeconds", s)}>
                    {s === 0 ? t("setup.off") : `${s}s`}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {cards.isError && <p className="text-sm text-destructive">{t("setup.bankUnavailable")}</p>}
      {startError && <p className="text-sm text-destructive">{t("error.generic")}</p>}
      <Button size="lg" disabled={!canStart} onClick={start}>
        {cards.isPending ? t("common.loading") : t("setup.start")}
      </Button>
    </div>
  )
}
