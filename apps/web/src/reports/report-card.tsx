import { REPORT_COMMENT_MAX, REPORT_REASONS, type Locale, type ReportReason } from "@vet-rounds/domain"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/input"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"
import { useSession } from "@/lib/auth"
import { flushReports, reportOutbox } from "./outbox"

/**
 * "Report this card", under a revealed answer, for signed-in players
 * (SPEC ADM-50). It never stops the game: the report is kept on the device
 * and sent in the background, now or when the network returns.
 */
export function ReportCard({ cardId, lang }: { readonly cardId: string; readonly lang: Locale }) {
  const { t } = useI18n()
  const session = useSession()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [comment, setComment] = useState("")
  const [sent, setSent] = useState(false)
  if (!session) return null

  if (sent) {
    return (
      <p role="status" className="text-xs text-muted-foreground">
        ✓ {t("report.thanks")}
      </p>
    )
  }
  if (!open) {
    return (
      <Button size="sm" variant="ghost" className="self-start px-0 text-xs text-muted-foreground" onClick={() => setOpen(true)}>
        {t("report.open")}
      </Button>
    )
  }

  const send = () => {
    if (!reason) return
    reportOutbox.add(session.user.id, { id: crypto.randomUUID(), cardId, lang, reason, comment: comment.trim() || null, at: Date.now() })
    void flushReports()
    setSent(true)
  }

  return (
    <form
      className="flex flex-col gap-2 rounded-md border p-3 text-sm"
      aria-label={t("report.title")}
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">{t("report.title")}</legend>
        {REPORT_REASONS.map((r) => (
          <label key={r} className="flex items-center gap-2">
            <input type="radio" name={`reason-${cardId}`} checked={reason === r} onChange={() => setReason(r)} />
            {t(`report.reason.${r}` as MessageKey)}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">{t("report.comment")}</span>
        <Textarea className="min-h-20" maxLength={REPORT_COMMENT_MAX} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!reason}>
          {t("report.send")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t("game.neverMind")}
        </Button>
      </div>
    </form>
  )
}
