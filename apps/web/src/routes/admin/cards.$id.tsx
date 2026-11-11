import type { AdminCard, CardVersion } from "@vet-rounds/api"
import type { CardStatus } from "@vet-rounds/domain"
import { useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useState } from "react"
import { keys, useAdminCards, useAdminStats, useCardHistory, useRevertCard, useSetCardStatus } from "@/api/queries"
import { useThresholds } from "@/admin/calibration"
import { CalibrationPanel } from "@/admin/components/calibration-panel"
import { CardForm } from "@/admin/components/card-form"
import { draftOf } from "@/admin/draft"
import { ArrowLeft, Check } from "lucide-react"
import { Banner } from "@/components/ui/banner"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { useCpdFormat } from "@/cpd/format"
import { useConfirm } from "@/components/confirm"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"

export const Route = createFileRoute("/admin/cards/$id")({ component: EditCard })

/** Edit one card: the form, its status, and its history (SPEC ADM-20..28). */
function EditCard() {
  const { id } = Route.useParams()
  const { t } = useI18n()
  const f = useCpdFormat()
  const cards = useAdminCards(true)
  const stats = useAdminStats(true)
  const [thresholds] = useThresholds()
  const queryClient = useQueryClient()
  // Remounting the form loads the card afresh: after a revert, or to take someone else's save.
  const [formKey, setFormKey] = useState(0)
  const [savedAt, setSavedAt] = useState<number | null>(null)

  if (!cards.data) return <p>{cards.isError ? t("error.generic") : t("common.loading")}</p>
  const current = cards.data.find((c) => c.card.id === id)
  if (!current) return <p>{t("admin.notFound")}</p>

  const reload = async () => {
    await queryClient.invalidateQueries({ queryKey: keys.adminCards })
    setFormKey((k) => k + 1)
  }

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin/cards" className="inline-flex items-center gap-1 self-start text-sm text-muted-foreground underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" />
        {t("admin.cards")}
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-mono text-[2rem] leading-tight font-bold text-heading">{id}</h1>
        <p className="text-sm text-muted-foreground">
          {t("admin.versionLine", { v: current.version, stamp: f.stamp(current.updatedAt), by: current.updatedBy ?? "—" })}
        </p>
      </div>
      <StatusBar card={current} onChange={() => setSavedAt(Date.now())} />
      {savedAt && (
        <Banner tone="good" icon={<Check />}>
          {t("admin.saved")}
        </Banner>
      )}
      <CardForm
        key={`${id}-${formKey}`}
        initial={draftOf(current)}
        existing={current}
        bank={cards.data}
        onSaved={() => setSavedAt(Date.now())}
        onReload={() => void reload()}
      />
      <CalibrationPanel card={current} stats={stats.data ?? []} thresholds={thresholds} />
      <History card={current} onReverted={() => setFormKey((k) => k + 1)} />
    </div>
  )
}

/** Draft, published or retired; retiring asks first and can be undone (SPEC ADM-25). */
function StatusBar({ card, onChange }: { readonly card: AdminCard; readonly onChange: () => void }) {
  const { t } = useI18n()
  const setStatus = useSetCardStatus(card.card.id)
  const confirm = useConfirm()
  const go = async (status: CardStatus) => {
    if (status === "retired" && !(await confirm({ title: t("admin.retire"), body: t("admin.retireConfirm"), confirmLabel: t("admin.retire"), destructive: true }))) return
    setStatus.mutate({ status, version: card.version }, { onSuccess: onChange })
  }
  const actions: Array<{ status: CardStatus; label: MessageKey }> =
    card.status === "draft"
      ? [{ status: "published", label: "admin.publish" }, { status: "retired", label: "admin.retire" }]
      : card.status === "published"
        ? [{ status: "draft", label: "admin.unpublish" }, { status: "retired", label: "admin.retire" }]
        : [{ status: "published", label: "admin.restore" }]
  return (
    <Panel className="flex flex-wrap items-center gap-3 py-4 text-sm">
      <span>
        {t("admin.status")}: <strong>{t(`admin.status.${card.status}` as MessageKey)}</strong> · {t(`admin.statusHint.${card.status}` as MessageKey)}
      </span>
      <span className="ml-auto flex gap-2">
        {actions.map((a) => (
          <Button key={a.status} size="sm" variant={a.status === "published" ? "default" : "outline"} disabled={setStatus.isPending} onClick={() => void go(a.status)}>
            {t(a.label)}
          </Button>
        ))}
      </span>
      {setStatus.isError && (
        <p role="alert" className="w-full font-bold text-error-text">
          {t("admin.conflict")}
        </p>
      )}
    </Panel>
  )
}

/** Every earlier version, with its date and author; any can be brought back (SPEC ADM-27). */
function History({ card, onReverted }: { readonly card: AdminCard; readonly onReverted: () => void }) {
  const { t } = useI18n()
  const f = useCpdFormat()
  const history = useCardHistory(card.card.id)
  const revert = useRevertCard(card.card.id)
  const confirm = useConfirm()
  const [open, setOpen] = useState<number | null>(null)

  const restore = async (v: CardVersion) => {
    if (!(await confirm({ title: t("admin.revert"), body: t("admin.revertConfirm", { v: v.version }), confirmLabel: t("admin.revert") }))) return
    revert.mutate({ to: v.version, version: card.version }, { onSuccess: onReverted })
  }

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-2xl">{t("admin.history")}</h2>
      {history.data?.length === 0 && <p className="text-sm text-muted-foreground">{t("admin.noHistory")}</p>}
      <ul className="flex flex-col divide-y rounded-2xl bg-muted text-sm [.light_&]:border">
        {history.data?.map((v) => (
          <li key={v.version} className="flex flex-col gap-2 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold">v{v.version}</span>
              <span className="text-muted-foreground">
                {f.stamp(v.editedAt)} · {v.editedBy ?? "—"} · {t(`admin.status.${v.status}` as MessageKey)}
              </span>
              <span className="ml-auto flex gap-2">
                <Button size="sm" variant="ghost" aria-expanded={open === v.version} onClick={() => setOpen(open === v.version ? null : v.version)}>
                  {open === v.version ? t("admin.hide") : t("admin.show")}
                </Button>
                <Button size="sm" variant="outline" disabled={revert.isPending} onClick={() => void restore(v)}>
                  {t("admin.revert")}
                </Button>
              </span>
            </div>
            {open === v.version && (
              <div className="surface flex flex-col gap-1 rounded-xl p-4">
                <p className="font-bold">{v.card.locales.en.prompt}</p>
                {v.card.locales.en.choices && <p className="text-muted-foreground">{v.card.locales.en.choices.join(" · ")}</p>}
                <p>{v.card.locales.en.answer}</p>
              </div>
            )}
          </li>
        ))}
      </ul>
      {revert.isError && (
        <p role="alert" className="text-sm font-bold text-error-text">
          {t("admin.conflict")}
        </p>
      )}
    </section>
  )
}
