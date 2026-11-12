import { DIFFICULTIES, DISCIPLINES, personKey, type CpdSession } from "@vet-rounds/domain"
import { bandVerb, OUTCOME_COUNT, outcomeText, people, toCsv, years, zoned } from "@vet-rounds/cpd"
import { createFileRoute, Link, Navigate } from "@tanstack/react-router"
import { useState } from "react"
import { useMe } from "@/api/queries"
import { Braces, Download } from "lucide-react"
import { GameIcon } from "@/components/game/game-icon"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { Select } from "@/components/ui/input"
import { SyncState } from "@/cpd/components/sync-state"
import { download, useCpdFormat } from "@/cpd/format"
import { useCpdCopy } from "@/cpd/store"
import { useLabels } from "@/game/labels"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"
import { cn } from "cn"

export const Route = createFileRoute("/records/")({ component: Records })

/**
 * The practice's CPD records. The owner gets the dashboard and the exports;
 * a member sees the sessions they took part in (SPEC §7.7, CPT-19).
 */
function Records() {
  const { t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  const copy = useCpdCopy()

  if (session === null) return <Navigate to="/" />
  const membership = me.data?.membership
  if (me.data && !membership) return <Navigate to="/onboarding" />
  if (!membership) return <p>{t("common.loading")}</p>

  if (copy.sessions.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-[2.5rem] leading-tight">{t("records.title")}</h1>
        <SyncState />
        <div className="flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed px-6 py-12 text-center">
          <GameIcon name="cardRandom" className="size-12 text-muted-foreground" />
          <p className="max-w-md">{t("records.empty")}</p>
          <Button asChild>
            <Link to="/setup">{t("home.play")}</Link>
          </Button>
        </div>
      </div>
    )
  }
  return membership.role === "owner" ? <Dashboard sessions={copy.sessions} /> : <MemberRecords sessions={copy.sessions} myKey={personKey(membership.displayName)} />
}

function Dashboard({ sessions }: { readonly sessions: ReadonlyArray<CpdSession> }) {
  const { t, locale } = useI18n()
  const labels = useLabels()
  const f = useCpdFormat()
  const allYears = years(sessions, f.timeZone)
  const [year, setYear] = useState<number | null>(null)
  const period = { timeZone: f.timeZone, year }
  // Read on the practice's clock: a session at 23:30 on 31 December belongs to that year (SPEC CPD-51).
  const shown = year === null ? sessions : sessions.filter((s) => zoned(s.startedAt, f.timeZone).year === year)
  const team = people(sessions, period)
  const teamHours = Math.round(team.reduce((sum, p) => sum + p.hours, 0) * 100) / 100
  const records = shown.reduce((n, s) => n + s.records.length, 0)
  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="text-[2.5rem] leading-tight">{t("records.dashboard")}</h1>
        <SyncState />
        <div className="flex flex-wrap items-center gap-2">
          {allYears.length > 1 && (
            <label className="flex items-center gap-2 text-sm font-bold">
              {t("records.year")}
              <Select value={year ?? ""} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : null)}>
                <option value="">{t("records.allYears")}</option>
                {allYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <Button variant="outline" size="sm" onClick={() => download(`the-vet-rounds-cpd-${year ?? today}.csv`, toCsv(sessions, period), "text/csv;charset=utf-8")}>
            <Download />
            {t("records.csvAll")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => download(`the-vet-rounds-cpd-${today}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), sessions }, null, 2), "application/json")}>
            <Braces />
            {t("records.json")}
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={t("records.people")} value={String(team.length)} />
        <Stat label={t("records.sessions")} value={String(shown.length)} />
        <Stat label={t("records.teamHours")} value={f.hours(teamHours)} hint={t("records.teamHoursHint")} lead />
        <Stat label={t("records.issued")} value={String(records)} />
      </dl>

      <section className="flex flex-col gap-2">
        <h2 className="text-2xl">{t("records.hoursPerPerson")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b-2 border-brass [.light_&]:border-felt">
                <th className="py-2 pr-3 font-bold">{t("records.person")}</th>
                <th className="pr-3 font-bold">{t("records.sessions")}</th>
                <th className="pr-3 font-bold">{t("records.hours")}</th>
                <th className="pr-3 font-bold">{t("record.questions")}</th>
                <th className="pr-3 font-bold">{t("records.outcomes")}</th>
                <th className="pr-3 font-bold">{t("records.lastAttended")}</th>
              </tr>
            </thead>
            <tbody>
              {team.map((p) => (
                <tr key={p.key} className="border-b align-top">
                  <td className="py-2 pr-3">
                    <Link to="/records/person/$key" params={{ key: p.key }} className="font-bold underline underline-offset-4 hover:text-brass [.light_&]:hover:text-felt">
                      {p.name}
                    </Link>
                    {p.unconfirmed > 0 && <div className="text-xs font-bold text-error-text">{t("records.unconfirmedAlert", { n: p.unconfirmed })}</div>}
                  </td>
                  <td className="py-2 pr-3">{p.sessions}</td>
                  <td className="py-2 pr-3">{f.hours(p.hours)}</td>
                  <td className="py-2 pr-3">
                    {p.faced} · {f.percent(p.correct, p.faced)}%
                  </td>
                  <td className="py-2 pr-3">
                    {p.outcomes}/{OUTCOME_COUNT}
                  </td>
                  <td className="py-2 pr-3">{f.shortDate(p.lastAttended)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t("records.identityNote")}</p>
      </section>

      <SessionsTable sessions={shown} />

      <details className="flex flex-col gap-2">
        <summary className="cursor-pointer font-display text-2xl text-heading">{t("records.allOutcomes")}</summary>
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {DISCIPLINES.flatMap((d) =>
            DIFFICULTIES.map((b) => (
              <li key={`${d}/${b}`}>
                <span className="font-bold">
                  {labels.discipline(d)}, {labels.difficulty(b)}:
                </span>{" "}
                {bandVerb(b, locale)} — {outcomeText(d, b, locale)}
              </li>
            )),
          )}
        </ul>
      </details>
    </div>
  )
}

/** One figure of the dashboard. `lead` is the figure that matters, in brass: one per screen. */
function Stat({ label, value, hint, lead }: { readonly label: string; readonly value: string; readonly hint?: string; readonly lead?: boolean | undefined }) {
  return (
    <Panel className="flex flex-col gap-1">
      <dt className="text-sm font-bold text-muted-foreground">{label}</dt>
      <dd className={cn("font-display text-[1.75rem] leading-none tabular-nums text-heading sm:text-[2.5rem]", lead && "text-brass [.light_&]:text-[#8c7116]")}>{value}</dd>
      {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
    </Panel>
  )
}

function SessionsTable({ sessions }: { readonly sessions: ReadonlyArray<CpdSession> }) {
  const { t } = useI18n()
  const labels = useLabels()
  const f = useCpdFormat()
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-2xl">{t("records.sessions")}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b-2 border-brass [.light_&]:border-felt">
              <th className="py-2 pr-3 font-bold">{t("record.date")}</th>
              <th className="pr-3 font-bold">{t("record.activity")}</th>
              <th className="pr-3 font-bold">{t("records.hours")}</th>
              <th className="pr-3 font-bold">{t("records.participants")}</th>
              <th className="pr-3 font-bold">{t("records.confirmed")}</th>
              <th className="pr-3 font-bold">{t("record.sessionRef")}</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id} className="border-b">
                <td className="py-2 pr-3">
                  <Link to="/records/$sessionId" params={{ sessionId: s.id }} className="font-bold underline underline-offset-4 hover:text-brass [.light_&]:hover:text-felt">
                    {f.shortDate(s.startedAt)}
                  </Link>
                </td>
                <td className="py-2 pr-3">{labels.challengeName(s.challenge)}</td>
                <td className="py-2 pr-3">{f.hours(s.hours)}</td>
                <td className="py-2 pr-3">{s.records.length}</td>
                <td className="py-2 pr-3">
                  {s.records.filter((r) => r.confirmedAt !== null).length}/{s.records.length}
                </td>
                <td className="py-2 pr-3 font-mono text-xs">{s.id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** A member reads their own records only; the server sends nothing else (SPEC CPT-19). */
function MemberRecords({ sessions, myKey }: { readonly sessions: ReadonlyArray<CpdSession>; readonly myKey: string }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[2.5rem] leading-tight">{t("records.title")}</h1>
      <SyncState />
      {sessions.some((s) => s.records.some((r) => r.key === myKey)) && (
        <div>
          <Button asChild>
            <Link to="/records/person/$key" params={{ key: myKey }}>
              {t("records.myPack")}
            </Link>
          </Button>
        </div>
      )}
      <SessionsTable sessions={sessions} />
    </div>
  )
}
