import { Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"
import { setTheme, useTheme } from "@/lib/theme"

/** Felt or light theme (direction Tapis). */
export function ThemeSwitch() {
  const { t } = useI18n()
  const theme = useTheme()
  const next = theme === "felt" ? "light" : "felt"
  return (
    <Button variant="outline" size="icon-sm" aria-label={t(next === "light" ? "theme.toLight" : "theme.toFelt")} title={t(next === "light" ? "theme.toLight" : "theme.toFelt")} onClick={() => setTheme(next)}>
      {theme === "felt" ? <Sun /> : <Moon />}
    </Button>
  )
}
