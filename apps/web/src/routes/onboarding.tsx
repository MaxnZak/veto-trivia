import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router"
import { useState, type FormEvent } from "react"
import { useCreatePractice, useMe } from "@/api/queries"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"

export const Route = createFileRoute("/onboarding")({ component: Onboarding })

const COUNTRIES = ["GB", "FR", "ES", "IE", "BE", "CH", "LU", "PT", "DE", "IT", "NL"] as const

/** First sign-in: create the practice (SPEC CPT-04). */
function Onboarding() {
  const { t, locale } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  const create = useCreatePractice()
  const navigate = useNavigate()
  const [name, setName] = useState("")
  const [displayName, setDisplayName] = useState(session?.user.user_metadata["full_name"] ?? "")
  const [country, setCountry] = useState<string>(locale === "fr" ? "FR" : locale === "es" ? "ES" : "GB")

  if (session === null) return <Navigate to="/" />
  if (me.data?.membership) return <Navigate to="/home" />

  const submit = (e: FormEvent) => {
    e.preventDefault()
    create.mutate({ name, displayName, country }, { onSuccess: () => void navigate({ to: "/home" }) })
  }

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardTitle>{t("onboarding.title")}</CardTitle>
        <CardDescription>{t("onboarding.lead")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="practice">{t("onboarding.practiceName")}</Label>
            <Input id="practice" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="display-name">{t("onboarding.displayName")}</Label>
            <Input id="display-name" required maxLength={18} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="country">{t("onboarding.country")}</Label>
            <select id="country" className="h-9 rounded-md border bg-transparent px-3" value={country} onChange={(e) => setCountry(e.target.value)}>
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {new Intl.DisplayNames([locale], { type: "region" }).of(c)}
                </option>
              ))}
            </select>
          </div>
          {create.isError && <p role="alert" className="text-sm text-destructive">{t("error.generic")}</p>}
          <Button type="submit" disabled={create.isPending}>
            {t("onboarding.submit")}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
