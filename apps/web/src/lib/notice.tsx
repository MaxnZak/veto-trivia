import { useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"

/*
 * One message at the top of the screen for things that happened out of sight:
 * a sync after sign-in, another practice's copy removed, a sign-out that could
 * not reach the server. It stays until dismissed.
 */

let current: MessageKey | null = null
const listeners = new Set<() => void>()
const set = (next: MessageKey | null) => {
  current = next
  for (const l of listeners) l()
}

export const notify = (key: MessageKey) => set(key)

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function NoticeBar() {
  const { t } = useI18n()
  const key = useSyncExternalStore(subscribe, () => current, () => null)
  if (!key) return null
  return (
    <div role="status" className="mx-auto flex w-full max-w-5xl items-start justify-between gap-4 rounded-md border px-4 py-3 text-sm print:hidden">
      <p>{t(key)}</p>
      <Button size="sm" variant="ghost" onClick={() => set(null)}>
        {t("common.dismiss")}
      </Button>
    </div>
  )
}
