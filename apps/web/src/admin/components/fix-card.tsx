import { useEffect, useEffectEvent, useRef, useState } from "react"
import { useAdminCards, useMe } from "@/api/queries"
import { Check, PenLine } from "lucide-react"
import { Banner } from "@/components/ui/banner"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"
import { draftOf } from "../draft"
import { CardForm } from "./card-form"

/**
 * "Fix this card", under a revealed answer, for administrators only: that is
 * when a mistake is spotted (SPEC ADM-30). The answer is already revealed, so
 * the question timer has stopped; the game waits behind the editor. A save
 * reaches every practice from its next bank load, this table included.
 */
export function FixCard({ cardId }: { readonly cardId: string }) {
  const { t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  const [open, setOpen] = useState(false)
  if (!me.data?.isAdmin) return null
  return (
    <>
      <Button size="sm" variant="ghost" className="self-start px-0 text-xs text-muted-foreground" onClick={() => setOpen(true)}>
        <PenLine />
        {t("fix.open")}
      </Button>
      {open && <FixCardDialog cardId={cardId} onClose={() => setOpen(false)} />}
    </>
  )
}

function FixCardDialog({ cardId, onClose }: { readonly cardId: string; readonly onClose: () => void }) {
  const { t } = useI18n()
  const cards = useAdminCards(true)
  const [saved, setSaved] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const card = cards.data?.find((c) => c.card.id === cardId)

  // Escape closes. Focus moves into the editor once, on opening, never again while typing.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") onClose()
  })
  useEffect(() => {
    panel.current?.focus()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-felt-night/75 p-4 backdrop-blur-[2px]">
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("fix.title", { id: cardId })} className="surface mx-auto flex max-w-5xl flex-col gap-4 rounded-2xl p-6 shadow-[0_8px_0_var(--felt-night)] outline-none sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-mono text-2xl font-bold">{t("fix.title", { id: cardId })}</h2>
          <Button variant="outline" onClick={onClose}>
            {t("fix.back")}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">{t("fix.lead")}</p>
        {saved && (
          <Banner tone="good" icon={<Check />}>
            {t("admin.saved")}
          </Banner>
        )}
        {!cards.data ? (
          <p>{cards.isError ? t("error.generic") : t("common.loading")}</p>
        ) : !card ? (
          <p>{t("admin.notFound")}</p>
        ) : (
          <CardForm initial={draftOf(card)} existing={card} bank={cards.data} onSaved={() => setSaved(true)} />
        )}
      </div>
    </div>
  )
}
