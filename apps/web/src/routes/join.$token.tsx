import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useState, type FormEvent } from "react"
import { ApiError } from "@/api/client"
import { useInvitationPreview, useJoin, useMe } from "@/api/queries"
import { GoogleButton } from "@/components/google-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Info, TriangleAlert } from "lucide-react"
import { Banner } from "@/components/ui/banner"
import { FieldHint, Input } from "@/components/ui/input"
import { Panel } from "@/components/ui/panel"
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
    <Card className="mx-auto w-full max-w-xl -rotate-[0.6deg]">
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
        <Banner tone="error" role="alert" icon={<TriangleAlert />}>
          {t(invalidReason(preview.error) ?? "error.generic")}
        </Banner>
        <Button variant="outline" className="self-start" asChild>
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
        <Banner role="alert" icon={<Info />}>
          {t("join.alreadyMember", { practice: me.data.membership.practiceName })}
        </Banner>
        <Button className="self-start" asChild>
          <Link to="/home">{t("join.toHome")}</Link>
        </Button>
      </>,
      practiceName,
    )
  }

  return (
    <Card className="mx-auto w-full max-w-xl -rotate-[0.6deg]">
      <CardHeader>
        <CardDescription className="text-sm font-semibold">{t("join.kicker")}</CardDescription>
        <CardTitle>{practiceName}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p>{t("join.lead", { practice: practiceName })}</p>
        <Panel className="flex items-start gap-3 text-sm">
          <Info className="mt-0.5 size-[18px] shrink-0 text-heading" />
          <p>{t("join.ownerReads")}</p>
        </Panel>
        <p className="text-sm text-muted-foreground">{t("join.expires", { date: f.date(expiresAt) })}</p>
        {session === null ? (
          <>
            <GoogleButton className="self-start" onClick={() => void signInWithGoogle(`${window.location.origin}/join/${encodeURIComponent(token)}`)}>
              {t("landing.signIn")}
            </GoogleButton>
            <p className="text-sm text-muted-foreground">{t("join.googleNote")}</p>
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
        <FieldHint>{t("join.nameHint")}</FieldHint>
      </div>
      {joinError && (
        <Banner tone="error" role="alert" icon={<TriangleAlert />}>
          {t(joinError)}
        </Banner>
      )}
      <Button type="submit" className="self-start" disabled={join.isPending || !displayName.trim()}>
        {t("join.submit", { practice: practiceName })}
      </Button>
    </form>
  )
}
