import { recordsOf } from "@vet-rounds/cpd"
import { createFileRoute, Link, Navigate } from "@tanstack/react-router"
import { ArrowLeft, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { RecordSheet } from "@/cpd/components/record-sheet"
import { SyncState } from "@/cpd/components/sync-state"
import { useCpdFormat } from "@/cpd/format"
import { useCpdCopy } from "@/cpd/store"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"

export const Route = createFileRoute("/records/person/$key")({ component: PersonalPack })

/** All of one person's records, printable as one PDF; the reflections stay editable (SPEC CPD-56). */
function PersonalPack() {
  const { key } = Route.useParams()
  const { t } = useI18n()
  const f = useCpdFormat()
  const session = useSession()
  const copy = useCpdCopy()

  if (session === null) return <Navigate to="/" />
  const entries = recordsOf(copy.sessions, key)
  const name = entries[0]?.record.name ?? key
  const hours = Math.round(entries.reduce((sum, e) => sum + e.session.hours, 0) * 100) / 100

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3 print:hidden">
        <Link to="/records" className="inline-flex items-center gap-1 self-start text-sm text-muted-foreground underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {t("records.back")}
        </Link>
        <h1 className="text-[2.5rem] leading-tight">
          {t("records.pack")}: {name}
        </h1>
        <p className="text-sm">{t("records.packFacts", { n: entries.length, hours: f.hours(hours) })}</p>
        <SyncState />
        {entries.length > 0 && (
          <div>
            <Button onClick={() => window.print()}>
            <Printer />
            {t("records.printAll")}
          </Button>
          </div>
        )}
      </div>
      {entries.length === 0 && <p>{t("records.notFound")}</p>}
      {entries.map(({ session: s, record }) => (
        <RecordSheet key={record.recordId} session={s} record={record} />
      ))}
    </div>
  )
}
