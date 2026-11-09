import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useState, type FormEvent } from "react"
import { ApiError } from "@/api/client"
import { useInvitationPreview, useJoin, useMe } from "@/api/queries"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useCpdFormat } from "@/cpd/format"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"
import { useSession } from "@/lib/auth"
import { signInWithGoogle } from "@/lib/supabase"

export const Route = createFileRoute("/join/$token")({ component: Join })

const INVALID: Record<string, MessageKey> = { expired: "join.expired", revoked: "join.revoked", unknown: "join.unknown" }

/** Why a link cannot be used (SPEC CPT-17), or null if the error is something else. */
const invalidReason = (error: unknown): MessageKey | null =>
  error instanceof ApiError && error.tag === "InvitationInvalid" ? (INVALID[error.reason ?? "unknown"] ?? "join.unknown") : null

/**
 * Arriving through an invitation link (SPEC CPT-16): the practice's name, then
 * Google, then the name on one's records. The screen says plainly that the
 * owner will read those records, mistakes included.
 */
function Join() {
  const { token } = Route.useParams()
  const { t } = useI18n()
  const f = useCpdFormat()
  const session = useSession()
  const me = useMe(!!session)
  const preview = useInvitationPreview(token)

  const shell = (body: React.ReactNode, title = t("join.title")) => (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{body}</CardContent>
    </Card>
  )

  if (preview.isPending || session === undefined || (session && me.isPending)) return <p>{t("common.loading")}</p>
  if (preview.isError) {
    return shell(
      <>
        <p role="alert">{t(invalidReason(preview.error) ?? "error.generic")}</p>
        <Button variant="outline" asChild>
          <Link to="/">{t("join.toLanding")}</Link>
        </Button>
      </>,
    )
  }
  const { practiceName, expiresAt } = preview.data

  // Already in a practice: nothing changes (SPEC CPT-12, CPT-17).
  if (me.data?.membership) {
    return shell(
      <>
        <p role="alert">{t("join.alreadyMember", { practice: me.data.membership.practiceName })}</p>
        <Button asChild>
          <Link to="/home">{t("join.toHome")}</Link>
        </Button>
      </>,
      practiceName,
    )
  }

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardDescription>{t("join.kicker")}</CardDescription>
        <CardTitle className="text-2xl">{practiceName}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p>{t("join.lead", { practice: practiceName })}</p>
        <p className="rounded-md border p-3 text-sm">{t("join.ownerReads")}</p>
        <p className="text-xs text-muted-foreground">{t("join.expires", { date: f.date(expiresAt) })}</p>
        {session === null ? (
          <>
            <Button onClick={() => void signInWithGoogle(`${window.location.origin}/join/${encodeURIComponent(token)}`)}>{t("landing.signIn")}</Button>
            <p className="text-xs text-muted-foreground">{t("join.googleNote")}</p>
          </>
        ) : (
          <JoinForm token={token} practiceName={practiceName} googleName={String(session.user.user_metadata["full_name"] ?? "")} />
        )}
      </CardContent>
    </Card>
  )
}

/** Mounted once the Google session is known, so the name starts from the Google profile (SPEC CPT-16). */
function JoinForm({ token, practiceName, googleName }: { readonly token: string; readonly practiceName: string; readonly googleName: string }) {
  const { t } = useI18n()
  const join = useJoin()
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState(googleName.trim().slice(0, 18))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    join.mutate({ token, displayName }, { onSuccess: () => void navigate({ to: "/home" }) })
  }
  const joinError = join.error ? (invalidReason(join.error) ?? (join.error instanceof ApiError && join.error.tag === "Conflict" ? "join.nameTaken" : "error.generic")) : null
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <div className="flex flex-col gap-2">
        <Label htmlFor="display-name">{t("onboarding.displayName")}</Label>
        <Input id="display-name" required maxLength={18} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        <p className="text-xs text-muted-foreground">{t("join.nameHint")}</p>
      </div>
      {joinError && (
        <p role="alert" className="text-sm text-destructive">
          {t(joinError)}
        </p>
      )}
      <Button type="submit" disabled={join.isPending || !displayName.trim()}>
        {t("join.submit", { practice: practiceName })}
      </Button>
    </form>
  )
}
