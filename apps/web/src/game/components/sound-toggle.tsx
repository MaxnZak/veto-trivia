import { Volume2, VolumeX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"
import { soundSettings, useSoundOn } from "../sound"

/** Sound on or off during the game, remembered on the device (SPEC TRV-11). The label says what a press will do. */
export function SoundToggle() {
  const { t } = useI18n()
  const on = useSoundOn()
  const label = on ? t("game.sound.mute") : t("game.sound.unmute")
  return (
    <Button size="icon-sm" variant="outline" aria-label={label} title={label} onClick={() => soundSettings.set(!on)}>
      {on ? <Volume2 /> : <VolumeX />}
    </Button>
  )
}
