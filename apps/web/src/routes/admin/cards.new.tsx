import type { AdminCard } from "@vet-rounds/api"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { useAdminCards } from "@/api/queries"
import { CardForm } from "@/admin/components/card-form"
import { newDraft } from "@/admin/draft"
import { ArrowLeft, Check } from "lucide-react"
import { Banner } from "@/components/ui/banner"
import { useI18n } from "@/i18n"

export const Route = createFileRoute("/admin/cards/new")({ component: NewCard })

/** Write a card; "save and new" keeps the bank, discipline, colour and type for the next one (SPEC ADM-24). */
function NewCard() {
  const { t } = useI18n()
  const cards = useAdminCards(true)
  const navigate = useNavigate()
  const [form, setForm] = useState({ key: 0, initial: newDraft() })
  const [last, setLast] = useState<AdminCard | null>(null)

  const onSaved = (saved: AdminCard, andNew: boolean) => {
    if (!andNew) {
      void navigate({ to: "/admin/cards/$id", params: { id: saved.card.id } })
      return
    }
    setLast(saved)
    setForm((f) => ({ key: f.key + 1, initial: newDraft({ bank: saved.bank, category: saved.card.category, difficulty: saved.card.difficulty, type: saved.card.type }) }))
  }

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin/cards" className="inline-flex items-center gap-1 self-start text-sm text-muted-foreground underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" />
        {t("admin.cards")}
      </Link>
      <h1 className="text-[2.5rem] leading-tight">{t("admin.newCard")}</h1>
      {last && (
        <Banner tone="good" icon={<Check />}>
          {t("admin.savedAs", { id: last.card.id })}{" "}
          <Link to="/admin/cards/$id" params={{ id: last.card.id }} className="font-bold underline underline-offset-4">
            {t("admin.open")}
          </Link>
        </Banner>
      )}
      <CardForm key={form.key} initial={form.initial} existing={null} bank={cards.data ?? []} onSaved={onSaved} />
    </div>
  )
}
