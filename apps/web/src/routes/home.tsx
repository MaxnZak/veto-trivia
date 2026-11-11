import { createFileRoute, Link, Navigate } from "@tanstack/react-router"
import { useQueryClient } from "@tanstack/react-query"
import { useBank, useMe } from "@/api/queries"
import { signOutSafely } from "@/cpd/account"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useConfirm } from "@/components/confirm"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"

export const Route = createFileRoute("/home")({ component: Home })

/** Placeholder for the setup screen: proves the signed-in path end to end. */
function Home() {
  const { t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  const bank = useBank(!!me.data?.membership)
  const queryClient = useQueryClient()
  const confirm = useConfirm()

  if (session === null) return <Navigate to="/" />
  if (me.data && !me.data.membership) return <Navigate to="/onboarding" />
  const membership = me.data?.membership
  if (!membership) return <p>{t("common.loading")}</p>

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardTitle>{membership.practiceName}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p>
          {membership.displayName} · {t(membership.role === "owner" ? "home.role.owner" : "home.role.member")}
        </p>
        <p className="text-muted-foreground">{bank.data ? t("home.bank", { n: bank.data.cards.length }) : t("common.loading")}</p>
        <Button asChild>
          <Link to="/setup">{t("home.play")}</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/records">{t("nav.records")}</Link>
        </Button>
        {membership.role === "owner" && (
          <Button variant="outline" asChild>
            <Link to="/practice">{t("nav.practice")}</Link>
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={async () => {
            if (await confirm({ title: t("home.signOut"), body: t("home.signOutConfirm"), confirmLabel: t("home.signOut") })) await signOutSafely(queryClient)
          }}
        >
          {t("home.signOut")}
        </Button>
      </CardContent>
    </Card>
  )
}
