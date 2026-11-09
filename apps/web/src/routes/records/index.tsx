import { DIFFICULTIES, DISCIPLINES, personKey, type CpdSession } from "@vet-rounds/domain"
import { bandVerb, OUTCOME_COUNT, outcomeText, people, toCsv, years, zoned } from "@vet-rounds/cpd"
import { createFileRoute, Link, Navigate } from "@tanstack/react-router"
import { useState } from "react"
import { useMe } from "@/api/queries"
import { Button } from "@/components/ui/button"
import { SyncState } from "@/cpd/components/sync-state"
import { download, useCpdFormat } from "@/cpd/format"
import { useCpdCopy } from "@/cpd/store"
import { useLabels } from "@/game/labels"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"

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
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{t("records.title")}</h1>
        <SyncState />
        <p>{t("records.empty")}</p>
        <div>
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
        <h1 className="text-2xl font-semibold">{t("records.dashboard")}</h1>
        <SyncState />
        <div className="flex flex-wrap items-center gap-2">
          {allYears.length > 1 && (
            <label className="flex items-center gap-2 text-sm">
              {t("records.year")}
              <select className="rounded-md border bg-transparent px-2 py-1" value={year ?? ""} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : null)}>
                <option value="">{t("records.allYears")}</option>
                {allYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button variant="outline" onClick={() => download(`the-vet-rounds-cpd-${year ?? today}.csv`, toCsv(sessions, period), "text/csv;charset=utf-8")}>
            {t("records.csvAll")}
          </Button>
          <Button variant="outline" onClick={() => download(`the-vet-rounds-cpd-${today}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), sessions }, null, 2), "application/json")}>
            {t("records.json")}
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label={t("records.people")} value={String(team.length)} />
        <Stat label={t("records.sessions")} value={String(shown.length)} />
        <Stat label={t("records.teamHours")} value={f.hours(teamHours)} hint={t("records.teamHoursHint")} />
        <Stat label={t("records.issued")} value={String(records)} />
      </dl>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t("records.hoursPerPerson")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b">
                <th className="py-2 pr-3 font-medium">{t("records.person")}</th>
                <th className="pr-3 font-medium">{t("records.sessions")}</th>
                <th className="pr-3 font-medium">{t("records.hours")}</th>
                <th className="pr-3 font-medium">{t("record.questions")}</th>
                <th className="pr-3 font-medium">{t("records.outcomes")}</th>
                <th className="pr-3 font-medium">{t("records.lastAttended")}</th>
              </tr>
            </thead>
            <tbody>
              {team.map((p) => (
                <tr key={p.key} className="border-b align-top">
                  <td className="py-2 pr-3">
                    <Link to="/records/person/$key" params={{ key: p.key }} className="underline">
                      {p.name}
                    </Link>
                    {p.unconfirmed > 0 && <div className="text-xs text-destructive">{t("records.unconfirmedAlert", { n: p.unconfirmed })}</div>}
                  </td>
                  <td className="pr-3">{p.sessions}</td>
                  <td className="pr-3">{f.hours(p.hours)}</td>
                  <td className="pr-3">
                    {p.faced} · {f.percent(p.correct, p.faced)}%
                  </td>
                  <td className="pr-3">
                    {p.outcomes}/{OUTCOME_COUNT}
                  </td>
                  <td className="pr-3">{f.shortDate(p.lastAttended)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t("records.identityNote")}</p>
      </section>

      <SessionsTable sessions={shown} />

      <details className="flex flex-col gap-2">
        <summary className="cursor-pointer text-lg font-semibold">{t("records.allOutcomes")}</summary>
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {DISCIPLINES.flatMap((d) =>
            DIFFICULTIES.map((b) => (
              <li key={`${d}/${b}`}>
                <span className="font-medium">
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

function Stat({ label, value, hint }: { readonly label: string; readonly value: string; readonly hint?: string }) {
  return (
    <div className="rounded-md border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
    </div>
  )
}

function SessionsTable({ sessions }: { readonly sessions: ReadonlyArray<CpdSession> }) {
  const { t } = useI18n()
  const labels = useLabels()
  const f = useCpdFormat()
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{t("records.sessions")}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b">
              <th className="py-2 pr-3 font-medium">{t("record.date")}</th>
              <th className="pr-3 font-medium">{t("record.activity")}</th>
              <th className="pr-3 font-medium">{t("records.hours")}</th>
              <th className="pr-3 font-medium">{t("records.participants")}</th>
              <th className="pr-3 font-medium">{t("records.confirmed")}</th>
              <th className="pr-3 font-medium">{t("record.sessionRef")}</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id} className="border-b">
                <td className="py-2 pr-3">
                  <Link to="/records/$sessionId" params={{ sessionId: s.id }} className="underline">
                    {f.shortDate(s.startedAt)}
                  </Link>
                </td>
                <td className="pr-3">{labels.challengeName(s.challenge)}</td>
                <td className="pr-3">{f.hours(s.hours)}</td>
                <td className="pr-3">{s.records.length}</td>
                <td className="pr-3">
                  {s.records.filter((r) => r.confirmedAt !== null).length}/{s.records.length}
                </td>
                <td className="pr-3 font-mono text-xs">{s.id}</td>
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
      <h1 className="text-2xl font-semibold">{t("records.title")}</h1>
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
