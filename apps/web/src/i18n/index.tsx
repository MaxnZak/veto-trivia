import type { Locale } from "@vet-rounds/domain"
import { createContext, use, useMemo, useState, type ReactNode } from "react"
import { MESSAGES, type MessageKey } from "./messages"

const STORAGE_KEY = "vet-rounds.locale"

/** The browser's language if supported, else English (SPEC TRV-02). */
const initialLocale = (): Locale => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === "en" || saved === "fr" || saved === "es") return saved
  } catch {
    // storage unavailable: fall through
  }
  const nav = (globalThis.navigator?.language ?? "en").slice(0, 2)
  return nav === "fr" || nav === "es" ? nav : "en"
}

interface I18n {
  readonly locale: Locale
  readonly setLocale: (locale: Locale) => void
  readonly t: (key: MessageKey, vars?: Readonly<Record<string, string | number>>) => string
}

const I18nContext = createContext<I18n | null>(null)

export function I18nProvider({ children }: { readonly children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale)
  const value = useMemo<I18n>(
    () => ({
      locale,
      setLocale: (next) => {
        setLocaleState(next)
        try {
          localStorage.setItem(STORAGE_KEY, next)
        } catch {
          // not remembered, still applied
        }
        document.documentElement.lang = next
      },
      t: (key, vars = {}) => {
        let out: string = MESSAGES[locale][key]
        for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v))
        return out
      },
    }),
    [locale],
  )
  return <I18nContext value={value}>{children}</I18nContext>
}

export function useI18n(): I18n {
  const value = use(I18nContext)
  if (!value) throw new Error("useI18n outside I18nProvider")
  return value
}
