import { Check, Hourglass, RefreshCw, WifiOff } from "lucide-react"
import { Banner } from "@/components/ui/banner"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"
import { useCpdFormat } from "../format"
import { useCpdCopy } from "../store"
import { syncNow, useSyncStatus } from "../sync"

/**
 * Whether the server holds everything this device made (SPEC CPD-59, CPT-32).
 * With a session id, speaks for that session only.
 */
export function SyncState({ sessionId }: { readonly sessionId?: string }) {
  const { t } = useI18n()
  const f = useCpdFormat()
  const copy = useCpdCopy()
  const status = useSyncStatus()
  const waiting = sessionId === undefined ? copy.unsent.length : copy.unsent.includes(sessionId) ? 1 : 0

  const message =
    status.phase === "syncing"
      ? t("sync.syncing")
      : waiting > 0
        ? sessionId === undefined
          ? t("sync.waiting", { n: waiting })
          : t("sync.sessionWaiting")
        : status.lastSyncedAt !== null
          ? t("sync.saved", { stamp: f.stamp(status.lastSyncedAt) })
          : t("sync.savedOnPractice")

  return (
    <Banner
      tone={waiting > 0 ? "info" : "good"}
      icon={status.phase === "syncing" ? <RefreshCw /> : waiting > 0 ? status.phase === "failed" ? <WifiOff /> : <Hourglass /> : <Check />}
      className="print:hidden"
      actions={
        waiting > 0 &&
        status.phase !== "syncing" && (
          <Button size="sm" variant="secondary" onClick={() => void syncNow()}>
            {t("sync.retry")}
          </Button>
        )
      }
    >
      {message}
      {status.phase === "failed" && waiting > 0 && ` ${t("sync.offline")}`}
    </Banner>
  )
}
