import { DIFFICULTIES, type Difficulty, type Discipline, type Locale, type Miss, type Role } from "@vet-rounds/domain"
import { formatDay, t } from "./messages.ts"
import { inline, topicOf } from "./topic.ts"

/*
 * The first-person reflection draft (SPEC §7.6), in five moves: what the session
 * was, what went well, where the gaps were, what the shape of the misses says,
 * and what the participant will do about it. Every number and topic is theirs.
 * It is generated once, in the session's language, and then belongs to them.
 */

export interface ReflectionInput {
  readonly lang: Locale
  readonly challengeName: string
  readonly minutes: number
  readonly players: number
  readonly startedAt: number
  readonly faced: number
  readonly correct: number
  /** Per discipline actually faced, in game order. */
  readonly byDiscipline: ReadonlyArray<{ readonly discipline: Discipline; readonly faced: number; readonly correct: number }>
  /** Cards answered correctly, with their question text, to name the hardest one. */
  readonly corrects: ReadonlyArray<{ readonly question: string; readonly difficulty: Difficulty }>
  /** In the order they were played. */
  readonly misses: ReadonlyArray<Miss>
}

const DAY = 86_400_000

export const reflectionDraft = (input: ReflectionInput): string => {
  const { lang } = input
  const name = (d: Discipline) => t(lang, `discipline.${d}`)
  const band = (d: Difficulty) => t(lang, `difficulty.${d}`).toLowerCase()
  const list = (items: ReadonlyArray<string>): string => {
    if (items.length <= 1) return items.join("")
    return t(lang, "listAnd", { list: items.slice(0, -1).join(", "), last: items[items.length - 1] as string })
  }
  const date = formatDay(input.startedAt + 28 * DAY, lang)
  const disciplines = input.byDiscipline.map((d) => d.discipline)
  const L: Array<string> = []

  /* 1 · the session */
  const peers = input.players - 1
  const sessionVars = {
    session: input.challengeName,
    mins: input.minutes,
    disciplines: list(disciplines.map(name)) || t(lang, "noDiscipline"),
    faced: input.faced,
    correct: input.correct,
  }
  L.push(
    peers === 0
      ? t(lang, "session.solo", sessionVars)
      : t(lang, "session", { ...sessionVars, peers: t(lang, peers === 1 ? "peer.one" : "peer.many", { n: peers }) }),
  )

  /* 2 · what went well: the hardest card answered correctly, named */
  const best = [...input.corrects].sort((a, b) => DIFFICULTIES.indexOf(b.difficulty) - DIFFICULTIES.indexOf(a.difficulty))[0]
  const cleared = input.byDiscipline.filter((d) => d.faced >= 2 && d.correct === d.faced).map((d) => d.discipline)
  if (best || cleared.length) {
    const bits: Array<string> = []
    if (best) bits.push(t(lang, "well.hardest", { band: band(best.difficulty), topic: inline(topicOf(best.question)) }))
    if (cleared.length) bits.push(t(lang, "well.cleared", { disciplines: list(cleared.map(name)) }))
    L.push(t(lang, "well", { text: bits.join(t(lang, "joinAnd")) }))
  }

  /* a clean sheet still gets a plan: reach, not recall */
  if (!input.misses.length) {
    const thinnest = [...input.byDiscipline].sort((a, b) => a.faced - b.faced)[0]
    L.push(t(lang, "clean.gaps"))
    L.push(thinnest ? t(lang, "clean.plan", { cat: name(thinnest.discipline), date }) : t(lang, "clean.planNoCat", { date }))
    return L.join("\n\n")
  }

  /* 3 · where the gaps were */
  const byCat = new Map<Discipline, Array<Miss>>()
  for (const m of input.misses) byCat.set(m.discipline, [...(byCat.get(m.discipline) ?? []), m])
  const worst = [...byCat.keys()].sort((a, b) => (byCat.get(b)?.length ?? 0) - (byCat.get(a)?.length ?? 0))
  const ratio = (d: Discipline) => input.byDiscipline.find((x) => x.discipline === d) ?? { faced: 0, correct: 0 }
  const summary = worst.map((d) => t(lang, "gaps.ratio", { cat: name(d), correct: ratio(d).correct, faced: ratio(d).faced }))
  L.push(`${t(lang, "gaps", { summary: list(summary) })} ${t(lang, "gaps.intro")}`)
  const shown = input.misses.slice(0, 6)
  const bullets = shown.map((m) => t(lang, "gaps.bullet", { topic: m.topic, cat: name(m.discipline), band: band(m.difficulty) }))
  if (input.misses.length > shown.length) bullets.push(t(lang, "gaps.more", { n: input.misses.length - shown.length }))
  L.push(bullets.join("\n"))

  /* 4 · what the shape of the misses says */
  const deep = input.misses.filter((m) => m.difficulty === "orange" || m.difficulty === "red").length
  const shallow = input.misses.length - deep
  const level = deep > shallow ? "deep" : shallow > deep ? "shallow" : "mixed"
  const spread = worst.length <= 2 ? "focused" : worst.length >= 4 ? "spread" : "mixed"
  const steals = input.misses.filter((m) => m.role === ("steal" satisfies Role)).length

  const shape =
    spread === "focused"
      ? t(lang, "shape.focused", { disciplines: list(worst.map(name)) })
      : spread === "spread"
        ? t(lang, "shape.spread", { n: worst.length })
        : t(lang, "shape.mixed", { n: worst.length, cat: name(worst[0] as Discipline) })
  let tells = t(lang, "tells", { text: [shape, t(lang, `level.${level}`)].join(t(lang, "joinComma")) })
  if (steals >= 2 && steals * 2 >= input.misses.length) tells += ` ${t(lang, "tells.steals", { n: steals })}`
  L.push(tells)

  /* 5 · what happens because of it: up to three topics, taken from each named discipline */
  const focus = worst.slice(0, 2)
  const picked: Array<Miss> = []
  for (let round = 0; picked.length < 3 && round < 3; round++) {
    for (const d of focus) {
      const m = byCat.get(d)?.[round]
      if (m && picked.length < 3) picked.push(m)
    }
  }
  const named = focus.filter((d) => picked.some((m) => m.discipline === d))
  let plan = t(lang, "plan", { disciplines: list(named.map(name)), topics: list(picked.map((m) => inline(m.topic))), date })
  if (level === "deep") plan += ` ${t(lang, "plan.deep")}`
  else if (level === "shallow") plan += ` ${t(lang, "plan.shallow")}`
  L.push(plan)

  const one = input.misses[0] as Miss
  const shortAnswer = (s: string) => {
    const flat = s.replace(/\s+/g, " ").trim()
    if (flat.length <= 220) return flat
    const cut = flat.lastIndexOf(" ", 220)
    return `${flat.slice(0, cut > 120 ? cut : 220)}…`
  }
  L.push(
    one.answer
      ? t(lang, "one.withAnswer", { topic: inline(one.topic), answer: shortAnswer(one.answer), cat: name(one.discipline).toLowerCase() })
      : t(lang, "one", { topic: inline(one.topic), cat: name(one.discipline).toLowerCase() }),
  )

  const worstCat = worst[0] as Discipline
  const missedBand = [...DIFFICULTIES].reverse().find((d) => byCat.get(worstCat)?.some((m) => m.difficulty === d)) ?? "orange"
  L.push(t(lang, "nextTime", { cat: name(worstCat), band: band(missedBand) }))

  return L.join("\n\n")
}
