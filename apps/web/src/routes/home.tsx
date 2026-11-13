import { createFileRoute, Link, Navigate } from "@tanstack/react-router"
import { useMe } from "@/api/queries"
import { SignOutButton } from "@/components/sign-out"
import { TriangleAlert } from "lucide-react"
import { Banner } from "@/components/ui/banner"
import { Button, FULL_ON_PHONE } from "@/components/ui/button"
import { Card, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Panel } from "@/components/ui/panel"
import { SyncState } from "@/cpd/components/sync-state"
import { useCpdFormat } from "@/cpd/format"
import { useCards } from "@/game/cards"
import { useLabels } from "@/game/labels"
import { useSavedGame } from "@/game/store"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"

export const Route = createFileRoute("/home")({ component: Home })

/** The signed-in home: the practice, the way to a game, and where things stand (a game to resume, the records). */
function Home() {
  const { t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  // The same query as the game's setup: loading it here means "Play" opens with the bank ready.
  const bank = useCards("full", !!me.data?.membership)
  const labels = useLabels()
  const f = useCpdFormat()
  const saved = useSavedGame()

  if (session === null) return <Navigate to="/" />
  if (me.data && !me.data.membership) return <Navigate to="/onboarding" />
  const membership = me.data?.membership
  if (!membership) return <p>{t("common.loading")}</p>

  const resumable = saved && saved.source === "full" && saved.state.phase !== "victory" && saved.state.phase !== "ended"

  return (
    <div className="grid items-start gap-8 md:grid-cols-[1.2fr_1fr]">
      <Card className="-rotate-[0.6deg]">
        <CardHeader>
          <p className="text-sm font-semibold text-muted-foreground">{t("home.practice")}</p>
          <CardTitle className="text-[2.875rem] max-sm:text-[2.25rem] max-sm:leading-[1.05]">{membership.practiceName}</CardTitle>
          <p>
            {membership.displayName} · {t(membership.role === "owner" ? "home.role.owner" : "home.role.member")}
          </p>
          <p className="text-muted-foreground">{bank.data ? t("home.bank", { n: bank.data.cards.length }) : t("common.loading")}</p>
        </CardHeader>
        {/* On a phone the actions go full width, one under the other, in the order they are used. */}
        <CardFooter className="max-sm:flex-col max-sm:items-stretch">
          <Button size="lg" className={FULL_ON_PHONE} asChild>
            <Link to="/setup">{t("home.play")}</Link>
          </Button>
        </CardFooter>
        <CardFooter className="max-sm:flex-col max-sm:items-stretch">
          <Button variant="secondary" className={FULL_ON_PHONE} asChild>
            <Link to="/records">{t("nav.records")}</Link>
          </Button>
          {membership.role === "owner" && (
            <Button variant="outline" className={FULL_ON_PHONE} asChild>
              <Link to="/practice">{t("nav.practice")}</Link>
            </Button>
          )}
          {/* Signing out is rare here (it is also under Account): a quiet link. */}
          <SignOutButton quiet className="max-sm:min-h-11 max-sm:self-center" />
        </CardFooter>
      </Card>
      <div className="flex flex-col gap-4">
        {membership.closingAt !== null && (
          <Banner tone="error" icon={<TriangleAlert />}>
            {t("practice.closing", { practice: membership.practiceName, date: f.date(membership.closingAt) })}
          </Banner>
        )}
        {resumable && (
          <Panel className="flex flex-col items-start gap-3">
            <h3 className="font-bold">{t("setup.resume")}</h3>
            <p className="text-sm text-muted-foreground">
              {labels.challengeName(saved.state.challenge)} · {t("game.round", { n: saved.state.round })} · {saved.state.players.map((p) => p.name).join(", ")}
            </p>
            <Button size="sm" asChild>
              <Link to="/game">{t("setup.resume")}</Link>
            </Button>
          </Panel>
        )}
        <Panel className="flex flex-col gap-3">
          <h3 className="font-bold">{t("nav.records")}</h3>
          <SyncState />
        </Panel>
      </div>
    </div>
  )
}
