import { createFileRoute, Link, Navigate } from "@tanstack/react-router"
import { useMe } from "@/api/queries"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"
import { signInWithGoogle } from "@/lib/supabase"

export const Route = createFileRoute("/")({ component: Landing })

/** Public landing (SPEC ACC). Signed in, it routes to onboarding or home (SPEC NAV-03..05). */
function Landing() {
  const { t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)

  if (session === undefined || (session && me.isPending)) return <p>{t("common.loading")}</p>
  if (session && me.data) return <Navigate to={me.data.membership ? "/home" : "/onboarding"} />

  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <h1 className="text-3xl font-bold">{t("landing.tagline")}</h1>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void signInWithGoogle()}>{t("landing.signIn")}</Button>
        <Button variant="outline" asChild>
          <Link to="/setup" search={{ demo: true }}>
            {t("landing.demo")}
          </Link>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{t("landing.disclaimer")}</p>
    </section>
  )
}
