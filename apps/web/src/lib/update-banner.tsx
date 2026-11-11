import { useRegisterSW } from "virtual:pwa-register/react"
import { RefreshCw, WifiOff } from "lucide-react"
import { Banner } from "@/components/ui/banner"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"

const HOUR = 60 * 60_000

/**
 * The installed app (SPEC CPT-35). Once its files are on the device it says
 * so; when a new version is out it offers it, and only reloads when someone
 * chooses to: never in the middle of a game.
 */
export function UpdateBanner() {
  const { t } = useI18n()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    // A tab left open for days still learns about new versions.
    onRegisteredSW: (_url, registration) => {
      if (registration) setInterval(() => void registration.update(), HOUR)
    },
  })
  if (!needRefresh && !offlineReady) return null
  return (
    <div className="mx-auto w-full max-w-5xl px-6 print:hidden">
      <Banner
        tone="good"
        icon={needRefresh ? <RefreshCw /> : <WifiOff />}
        actions={
          <>
            {needRefresh && (
              <Button size="sm" onClick={() => void updateServiceWorker(true)}>
                {t("pwa.reload")}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setNeedRefresh(false)
                setOfflineReady(false)
              }}
            >
              {needRefresh ? t("pwa.later") : t("common.dismiss")}
            </Button>
          </>
        }
      >
        {needRefresh ? t("pwa.update") : t("pwa.offlineReady")}
      </Banner>
    </div>
  )
}
