import { useSyncExternalStore } from "react"
import { Info } from "lucide-react"
import { Banner } from "@/components/ui/banner"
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
    <div className="mx-auto w-full max-w-5xl px-6 print:hidden">
      <Banner
        icon={<Info />}
        actions={
          <Button size="sm" variant="ghost" onClick={() => set(null)}>
            {t("common.dismiss")}
          </Button>
        }
      >
        {t(key)}
      </Banner>
    </div>
  )
}
