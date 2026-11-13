import { createFileRoute, Link, Navigate } from "@tanstack/react-router"
import { useMe } from "@/api/queries"
import { Chip } from "@/components/game/chip"
import { Die, difficultyFace } from "@/components/game/die"
import { DisciplineIcon } from "@/components/game/game-icon"
import { PlayingCard } from "@/components/game/playing-card"
import { GoogleButton } from "@/components/google-button"
import { Button, FULL_ON_PHONE } from "@/components/ui/button"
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
    <div className="flex flex-col gap-12">
      <section className="grid items-center gap-10 pt-8 md:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-6">
          <h1 className="text-[2.5rem] leading-[1.04] max-sm:text-[2.125rem] max-sm:leading-[1.08] md:text-[3.25rem]">{t("landing.tagline")}</h1>
          <div className="flex flex-wrap gap-3 max-sm:flex-col max-sm:items-stretch">
            <GoogleButton size="lg" className={FULL_ON_PHONE} onClick={() => void signInWithGoogle()}>
              {t("landing.signIn")}
            </GoogleButton>
            <Button size="lg" variant="secondary" className={FULL_ON_PHONE} asChild>
              <Link to="/setup" search={{ demo: true }}>
                {t("landing.demo")}
              </Link>
            </Button>
          </div>
        </div>
        <TableScene />
      </section>
      <footer className="border-t pt-6">
        <p className="max-w-2xl text-sm text-muted-foreground">{t("landing.disclaimer")}</p>
      </footer>
    </div>
  )
}

/** The table, as a picture: three cards fanned out, a die and a few chips. */
function TableScene() {
  const card = (discipline: "cardio" | "nephro" | "neuro", difficulty: "orange" | "yellow" | "red", style: React.CSSProperties) => (
    <PlayingCard small discipline={discipline} difficulty={difficulty} className="absolute w-[180px]" style={style}>
      <div className="grid flex-1 place-items-center">
        <DisciplineIcon discipline={discipline} className="size-24" />
      </div>
    </PlayingCard>
  )
  // The fan is laid out in a 460 px square with room for the rotated corners; on a phone the
  // whole picture is scaled down rather than cut (no overflow clipping, no sideways scroll).
  return (
    <div aria-hidden="true" className="relative mx-auto size-[460px] shrink-0 max-sm:size-[345px]">
      <div className="absolute top-0 left-0 size-[460px] origin-top-left max-sm:scale-75">
        {card("cardio", "orange", { left: 44, top: 64, rotate: "-12deg" })}
        {card("nephro", "yellow", { left: 140, top: 32, rotate: "2deg" })}
        {card("neuro", "red", { left: 236, top: 68, rotate: "13deg" })}
        <div className="absolute top-[292px] left-[300px]">
          <Die face={difficultyFace("orange", 88)} size={88} tilt={12} />
        </div>
        <div className="absolute top-[376px] left-[52px] flex gap-1.5">
          <Chip difficulty="red" size={46} />
          <Chip difficulty="orange" size={46} />
          <Chip difficulty="green" size={46} />
        </div>
      </div>
    </div>
  )
}
