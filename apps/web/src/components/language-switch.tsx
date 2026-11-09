import { LOCALES } from "@vet-rounds/domain"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"

/** Switches the interface language from any screen (SPEC TRV-02). */
export function LanguageSwitch() {
  const { locale, setLocale } = useI18n()
  return (
    <div className="flex gap-1" role="group" aria-label="Language">
      {LOCALES.map((l) => (
        <Button key={l} size="sm" variant={l === locale ? "secondary" : "ghost"} aria-pressed={l === locale} onClick={() => setLocale(l)}>
          {l.toUpperCase()}
        </Button>
      ))}
    </div>
  )
}
