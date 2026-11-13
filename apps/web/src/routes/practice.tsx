import type { Member, NewInvitation } from "@vet-rounds/api"
import { createFileRoute, Navigate } from "@tanstack/react-router"
import { useState } from "react"
import { useClosePractice, useInvitations, useInvite, useMe, useMembers, useRemoveMember, useRevokeInvitation } from "@/api/queries"
import { Check, Copy, Link2, TriangleAlert } from "lucide-react"
import { Banner } from "@/components/ui/banner"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { Input } from "@/components/ui/input"
import { useCpdFormat } from "@/cpd/format"
import { useConfirm } from "@/components/confirm"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"

export const Route = createFileRoute("/practice")({ component: PracticePage })

const linkOf = (token: string) => `${window.location.origin}/join/${token}`

/** The owner's page: invitation links and members (SPEC CPT-11, CPT-18). */
function PracticePage() {
  const { t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  const membership = me.data?.membership
  const owner = membership?.role === "owner"

  if (session === null) return <Navigate to="/" />
  if (me.data && !membership) return <Navigate to="/onboarding" />
  if (!membership) return <p>{t("common.loading")}</p>
  if (!owner) return <Navigate to="/home" />

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-10">
      <h1 className="text-[2.5rem] leading-tight">{membership.practiceName}</h1>
      <Invitations />
      <Members />
      <Closing practice={membership.practiceName} closingAt={membership.closingAt} />
    </div>
  )
}

function Invitations() {
  const { t } = useI18n()
  const f = useCpdFormat()
  const invitations = useInvitations(true)
  const invite = useInvite()
  const revoke = useRevokeInvitation()
  const confirm = useConfirm()
  // The secret is shown once, right after it is made; the server keeps only its hash.
  const [fresh, setFresh] = useState<NewInvitation | null>(null)
  const [copied, setCopied] = useState(false)

  const make = () =>
    invite.mutate(undefined, {
      onSuccess: (created) => {
        setFresh(created)
        setCopied(false)
      },
    })
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      // clipboard refused: the link stays selectable in the field
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl">{t("practice.invitations")}</h2>
        <p className="text-sm text-muted-foreground max-sm:text-[15px]">{t("practice.invitationsLead")}</p>
      </div>
      <div>
        <Button onClick={make} disabled={invite.isPending}>
          <Link2 />
          {t("practice.newLink")}
        </Button>
      </div>
      {fresh && (
        <div className="surface flex flex-col gap-3 rounded-2xl p-6 shadow-(--card-shadow)" role="status">
          <p className="font-bold">{t("practice.linkReady", { date: f.date(fresh.expiresAt) })}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input readOnly value={linkOf(fresh.token)} aria-label={t("practice.link")} onFocus={(e) => e.target.select()} />
            <Button variant="secondary" className="shrink-0" onClick={() => void copy(linkOf(fresh.token))}>
              {copied ? <Check /> : <Copy />}
              {copied ? t("practice.copied") : t("practice.copy")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("practice.linkOnce")}</p>
        </div>
      )}
      {(invite.isError || revoke.isError || invitations.isError) && (
        <Banner tone="error" role="alert">
          {t("error.generic")}
        </Banner>
      )}
      {invitations.data && invitations.data.length > 0 ? (
        <Panel className="p-0">
          <ul className="flex flex-col divide-y">
          {invitations.data.map((i) => (
            <li key={i.id} className="flex min-h-14 items-center justify-between gap-3 px-5 py-2 text-sm">
              <span>
                {t("practice.linkMade", { date: f.shortDate(i.createdAt) })} · <span className="text-muted-foreground">{t("practice.linkExpires", { date: f.shortDate(i.expiresAt) })}</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={revoke.isPending}
                onClick={async () => {
                  if (!(await confirm({ title: t("practice.revoke"), body: t("practice.revokeConfirm"), confirmLabel: t("practice.revoke"), destructive: true }))) return
                  revoke.mutate(i.id)
                  if (fresh?.id === i.id) setFresh(null)
                }}
              >
                {t("practice.revoke")}
              </Button>
            </li>
          ))}
          </ul>
        </Panel>
      ) : (
        invitations.data && <p className="text-sm text-muted-foreground max-sm:text-[15px]">{t("practice.noLinks")}</p>
      )}
    </section>
  )
}

function Members() {
  const { t } = useI18n()
  const f = useCpdFormat()
  const members = useMembers(true)
  const remove = useRemoveMember()
  const confirm = useConfirm()
  const removeOne = async (m: Member) => {
    if (await confirm({ title: t("practice.remove"), body: t("practice.removeConfirm", { name: m.displayName }), confirmLabel: t("practice.remove"), destructive: true })) remove.mutate(m.userId)
  }
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl">{t("practice.members")}</h2>
        <p className="text-sm text-muted-foreground max-sm:text-[15px]">{t("practice.membersLead")}</p>
      </div>
      {remove.isError && (
        <Banner tone="error" role="alert">
          {t("error.generic")}
        </Banner>
      )}
      {members.data ? (
        <Panel className="p-0">
          <ul className="flex flex-col divide-y">
          {members.data.map((m) => (
            <li key={m.userId} className="flex min-h-14 items-center justify-between gap-3 px-5 py-2 text-sm">
              <span>
                <span className="font-bold">{m.displayName}</span>{" "}
                <span className="text-muted-foreground">
                  · {t(m.role === "owner" ? "home.role.owner" : "home.role.member")} · {t("practice.joined", { date: f.shortDate(m.joinedAt) })}
                </span>
              </span>
              {m.role === "member" && (
                <Button size="sm" variant="ghost" disabled={remove.isPending} onClick={() => void removeOne(m)}>
                  {t("practice.remove")}
                </Button>
              )}
            </li>
          ))}
          </ul>
        </Panel>
      ) : (
        <p>{t("common.loading")}</p>
      )}
    </section>
  )
}

/**
 * Closing the practice (docs/spec/RGPD.md §4): deleted 30 days later with
 * every session and record, unless the owner reopens it before.
 */
function Closing({ practice, closingAt }: { readonly practice: string; readonly closingAt: number | null }) {
  const { t } = useI18n()
  const f = useCpdFormat()
  const close = useClosePractice()
  const confirm = useConfirm()
  const ask = async () => {
    const date = f.date(Date.now() + 30 * 86_400_000)
    if (await confirm({ title: t("practice.close"), body: t("practice.closeConfirm", { practice, date }), confirmLabel: t("practice.close"), destructive: true })) close.mutate(true)
  }
  return (
    // The one thing on this page that cannot be undone quietly: a panel of its own, said to be sensitive.
    <Panel className="flex flex-col items-start gap-3">
      <p className="text-sm font-semibold text-muted-foreground">{t("common.dangerZone")}</p>
      <h2 className="text-2xl">{t("practice.close")}</h2>
      {closingAt === null ? (
        <>
          <p className="text-sm text-muted-foreground max-sm:text-[15px]">{t("practice.closeLead")}</p>
          <div>
            <Button variant="destructive" disabled={close.isPending} onClick={() => void ask()}>
              {t("practice.close")}
            </Button>
          </div>
        </>
      ) : (
        <Banner tone="error" className="w-full" icon={<TriangleAlert />} actions={<Button size="sm" variant="secondary" disabled={close.isPending} onClick={() => close.mutate(false)}>{t("practice.reopen")}</Button>}>
          {t("practice.closing", { practice, date: f.date(closingAt) })}
        </Banner>
      )}
      {close.isError && (
        <Banner tone="error" role="alert" className="w-full">
          {t("error.generic")}
        </Banner>
      )}
    </Panel>
  )
}
