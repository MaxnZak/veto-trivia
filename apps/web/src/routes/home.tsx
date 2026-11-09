import { createFileRoute, Link, Navigate } from "@tanstack/react-router"
import { useBank, useMe } from "@/api/queries"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"
import { signOut } from "@/lib/supabase"

export const Route = createFileRoute("/home")({ component: Home })

/** Placeholder for the setup screen: proves the signed-in path end to end. */
function Home() {
  const { t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  const bank = useBank(!!me.data?.membership)

  if (session === null) return <Navigate to="/" />
  if (me.data && !me.data.membership) return <Navigate to="/onboarding" />
  const membership = me.data?.membership
  if (!membership) return <p>{t("common.loading")}</p>

  return (
    <Card>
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
        <Button variant="outline" onClick={() => void signOut()}>
          {t("home.signOut")}
        </Button>
      </CardContent>
    </Card>
  )
}
