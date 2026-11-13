import { personKey, type CpdSession } from "@vet-rounds/domain"
import { toCsv } from "@vet-rounds/cpd"
import { useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router"
import { Braces, Download, Trash2, TriangleAlert } from "lucide-react"
import { useState } from "react"
import { useMe } from "@/api/queries"
import { useConfirm } from "@/components/confirm"
import { SignOutButton } from "@/components/sign-out"
import { Banner } from "@/components/ui/banner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Panel } from "@/components/ui/panel"
import { deleteAccountSafely } from "@/cpd/account"
import { download, useCpdFormat } from "@/cpd/format"
import { useCpdCopy } from "@/cpd/store"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"

export const Route = createFileRoute("/account")({ component: Account })

/** Only this person's records, from the sessions on the device (an owner's copy holds everyone's). */
const ownRecords = (sessions: ReadonlyArray<CpdSession>, key: string): ReadonlyArray<CpdSession> =>
  sessions.map((s) => ({ ...s, records: s.records.filter((r) => r.key === key) })).filter((s) => s.records.length > 0)

/**
 * One's own account (docs/spec/RGPD.md §5): who is signed in, the records in
 * one's name to download (access and portability), and deleting the account.
 */
function Account() {
  const { t } = useI18n()
  const f = useCpdFormat()
  const session = useSession()
  const me = useMe(!!session)
  const copy = useCpdCopy()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [problem, setProblem] = useState<"closeFirst" | "failed" | null>(null)
  const [pending, setPending] = useState(false)

  if (session === null) return <Navigate to="/" />
  if (!me.data) return <p>{t("common.loading")}</p>
  const membership = me.data.membership
  const mine = membership ? ownRecords(copy.sessions, personKey(membership.displayName)) : []
  const today = new Date().toISOString().slice(0, 10)

  const remove = async () => {
    if (!(await confirm({ title: t("account.delete"), body: t("account.deleteConfirm"), confirmLabel: t("account.delete"), destructive: true }))) return
    setPending(true)
    setProblem(null)
    try {
      const status = await deleteAccountSafely(queryClient)
      if (status === "deleted") void navigate({ to: "/" })
      else setProblem("closeFirst")
    } catch {
      setProblem("failed")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-[2.5rem] leading-tight">{t("account.title")}</h1>
        <p className="text-muted-foreground">{t("account.signedInAs", { email: me.data.email })}</p>
        {membership && (
          <p>
            {membership.displayName} · {membership.practiceName} · {t(membership.role === "owner" ? "home.role.owner" : "home.role.member")}
          </p>
        )}
        <SignOutButton className="mt-2 self-start" />
      </div>

      <Card className="gap-4">
        <h2 className="text-2xl">{t("account.data")}</h2>
        <p className="text-muted-foreground">{t("account.dataLead")}</p>
        {mine.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => download(`the-vet-rounds-my-records-${today}.csv`, toCsv(mine, { timeZone: f.timeZone, year: null }), "text/csv;charset=utf-8")}>
              <Download />
              {t("account.exportCsv")}
            </Button>
            <Button variant="outline" size="sm" onClick={() => download(`the-vet-rounds-my-records-${today}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), sessions: mine }, null, 2), "application/json")}>
              <Braces />
              {t("account.exportJson")}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground max-sm:text-[15px]">{t("account.noRecords")}</p>
        )}
        <Link to="/legal/$doc" params={{ doc: "privacy" }} className="self-start text-sm font-semibold underline underline-offset-4">
          {t("account.privacy")}
        </Link>
      </Card>

      <Panel className="flex flex-col items-start gap-3">
        <p className="text-sm font-semibold text-muted-foreground">{t("common.dangerZone")}</p>
        <h2 className="text-2xl">{t("account.delete")}</h2>
        <p className="text-sm text-muted-foreground max-sm:text-[15px]">{t("account.deleteLead")}</p>
        {problem && (
          <Banner tone="error" role="alert" icon={<TriangleAlert />} className="w-full">
            {problem === "closeFirst" ? t("account.closeFirst") : t("error.generic")}
          </Banner>
        )}
        <Button variant="destructive" disabled={pending} onClick={() => void remove()}>
          <Trash2 />
          {t("account.delete")}
        </Button>
      </Panel>
    </div>
  )
}
