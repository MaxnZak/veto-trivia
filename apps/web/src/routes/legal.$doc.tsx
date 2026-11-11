import { createFileRoute, Link, Navigate } from "@tanstack/react-router"
import { Card } from "@/components/ui/card"
import { useCpdFormat } from "@/cpd/format"
import { useI18n } from "@/i18n"
import { LEGAL, LEGAL_DOCS, type LegalDoc } from "@/legal/content"
import { LEGAL_UPDATED } from "@/legal/operator"

export const Route = createFileRoute("/legal/$doc")({ component: LegalPage })

const isDoc = (doc: string): doc is LegalDoc => (LEGAL_DOCS as ReadonlyArray<string>).includes(doc)

/** Privacy policy, terms of use and legal notice, open to everyone (docs/spec/RGPD.md §7). */
function LegalPage() {
  const { doc } = Route.useParams()
  const { t, locale } = useI18n()
  const f = useCpdFormat()
  if (!isDoc(doc)) return <Navigate to="/" />
  const text = LEGAL[locale][doc]
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <nav className="flex flex-wrap gap-5 text-sm font-semibold" aria-label={t("legal.notice")}>
        {LEGAL_DOCS.map((d) => (
          <Link key={d} to="/legal/$doc" params={{ doc: d }} className="text-muted-foreground underline-offset-4 hover:underline [&.active]:text-foreground [&.active]:underline">
            {t(`legal.${d}`)}
          </Link>
        ))}
      </nav>
      <Card className="gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-[2.25rem] leading-tight">{text.title}</h1>
          <p className="text-sm text-muted-foreground">{t("legal.updated", { date: f.date(LEGAL_UPDATED) })}</p>
        </div>
        {text.sections.map((s) => (
          <section key={s.heading} className="flex flex-col gap-2">
            <h2 className="font-display text-xl text-heading">{s.heading}</h2>
            {s.body.map((p) => (
              <p key={p} className="leading-relaxed">
                {p}
              </p>
            ))}
          </section>
        ))}
      </Card>
    </div>
  )
}
