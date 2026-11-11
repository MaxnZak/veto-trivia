import { toCsv } from "@vet-rounds/cpd"
import { createFileRoute, Link, Navigate } from "@tanstack/react-router"
import { useState } from "react"
import { flushSync } from "react-dom"
import { useMe } from "@/api/queries"
import { ArrowLeft, Download, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { RecordSheet } from "@/cpd/components/record-sheet"
import { SyncState } from "@/cpd/components/sync-state"
import { download, useCpdFormat } from "@/cpd/format"
import { useCpdCopy } from "@/cpd/store"
import { useSyncStatus } from "@/cpd/sync"
import { useLabels } from "@/game/labels"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"
import { cn } from "cn"

export const Route = createFileRoute("/records/$sessionId")({ component: SessionRecords })

/** Every record of one session, to read, complete and print (SPEC CPD-32, CPD-33). */
function SessionRecords() {
  const { sessionId } = Route.useParams()
  const { t } = useI18n()
  const labels = useLabels()
  const f = useCpdFormat()
  const session = useSession()
  const me = useMe(!!session)
  const copy = useCpdCopy()
  const status = useSyncStatus()
  // Printing one record hides the others for the length of the print dialog.
  const [only, setOnly] = useState<string | null>(null)

  if (session === null) return <Navigate to="/" />
  const cpd = copy.sessions.find((s) => s.id === sessionId)
  if (!cpd) return <p>{status.phase === "syncing" || me.isPending ? t("common.loading") : t("records.notFound")}</p>

  const printOne = (recordId: string) => {
    flushSync(() => setOnly(recordId))
    window.print()
    setOnly(null)
  }
  const confirmed = cpd.records.filter((r) => r.confirmedAt !== null).length
  const owner = me.data?.membership?.role === "owner"

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3 print:hidden">
        <Link to="/records" className="inline-flex items-center gap-1 self-start text-sm text-muted-foreground underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {t("records.back")}
        </Link>
        <h1 className="text-[2.5rem] leading-tight">{t("records.sessionTitle")}</h1>
        <p className="text-sm">
          {t("records.sessionFacts", {
            activity: labels.challengeName(cpd.challenge),
            date: f.date(cpd.startedAt),
            mins: cpd.minutes,
            n: cpd.records.length,
            id: cpd.id,
          })}
          {" · "}
          {t("records.confirmations", { n: confirmed, all: cpd.records.length })}
        </p>
        <SyncState sessionId={cpd.id} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => window.print()}>
            <Printer />
            {t("records.printAll")}
          </Button>
          {owner && (
            <Button variant="outline" onClick={() => download(`the-vet-rounds-cpd-${cpd.id}.csv`, toCsv([cpd], { timeZone: f.timeZone }), "text/csv;charset=utf-8")}>
              <Download />
              {t("records.csv")}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t("records.printHint")}</p>
      </div>
      {cpd.records.map((record) => (
        <div key={record.recordId} className={cn(only !== null && only !== record.recordId && "print:hidden")}>
          <RecordSheet session={cpd} record={record} onPrint={() => printOne(record.recordId)} />
        </div>
      ))}
    </div>
  )
}
