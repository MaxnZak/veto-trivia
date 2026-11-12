import { LOCALES, type Locale } from "@vet-rounds/domain"
import { Segmented } from "@/components/ui/segmented"
import { useI18n } from "@/i18n"

/** Switches the interface language from any screen (SPEC TRV-02). */
export function LanguageSwitch() {
  const { locale, setLocale } = useI18n()
  return <Segmented<Locale> size="sm" label="Language" value={locale} onChange={setLocale} options={LOCALES.map((l) => ({ value: l, label: l.toUpperCase() }))} />
}
