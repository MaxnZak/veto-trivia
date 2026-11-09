import type { AdminCard } from "@vet-rounds/api"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { useAdminCards } from "@/api/queries"
import { CardForm } from "@/admin/components/card-form"
import { newDraft } from "@/admin/draft"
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
    <div className="flex flex-col gap-4">
      <Link to="/admin/cards" className="text-sm text-muted-foreground underline">
        ← {t("admin.cards")}
      </Link>
      <h1 className="text-2xl font-semibold">{t("admin.newCard")}</h1>
      {last && (
        <p role="status" className="rounded-md border p-3 text-sm">
          {t("admin.savedAs", { id: last.card.id })}{" "}
          <Link to="/admin/cards/$id" params={{ id: last.card.id }} className="underline">
            {t("admin.open")}
          </Link>
        </p>
      )}
      <CardForm key={form.key} initial={form.initial} existing={null} bank={cards.data ?? []} onSaved={onSaved} />
    </div>
  )
}
