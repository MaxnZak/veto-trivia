import type { Locale } from "@vet-rounds/domain"
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react"
import { en, type MessageKey, type Messages } from "./messages"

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

/*
 * English ships with the app; another language is fetched once, when it is
 * first needed (its own small chunk, precached for offline use). A failed
 * fetch falls back to English rather than leaving the screen blank.
 */
const loaded: Partial<Record<Locale, Messages>> = { en }
const loading = new Map<Locale, Promise<void>>()

/** Fetch a language's texts; resolves once `t` can use them (or English stands in). */
export const loadLocale = (locale: Locale): Promise<void> => {
  if (loaded[locale]) return Promise.resolve()
  let p = loading.get(locale)
  if (!p) {
    const fetched = locale === "fr" ? import("./fr").then((m) => m.fr) : import("./es").then((m) => m.es)
    p = fetched.then(
      (messages) => {
        loaded[locale] = messages
      },
      () => {
        loading.delete(locale)
      },
    )
    loading.set(locale, p)
  }
  return p
}

// Start fetching the remembered language as soon as the app starts, before the first render asks for it.
const startLocale = typeof window === "undefined" ? "en" : initialLocale()
if (startLocale !== "en") void loadLocale(startLocale)

interface I18n {
  readonly locale: Locale
  readonly setLocale: (locale: Locale) => void
  readonly t: (key: MessageKey, vars?: Readonly<Record<string, string | number>>) => string
}

const I18nContext = createContext<I18n | null>(null)

export function I18nProvider({ children }: { readonly children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale)
  // Set once the first language is in: until then nothing is drawn, so a French table never sees English flash by.
  const [ready, setReady] = useState(() => loaded[locale] !== undefined)
  useEffect(() => {
    if (ready) return
    let live = true
    void loadLocale(locale).then(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [locale, ready])

  const value = useMemo<I18n>(() => {
    const messages = loaded[locale] ?? en
    return {
      locale,
      setLocale: (next) => {
        try {
          localStorage.setItem(STORAGE_KEY, next)
        } catch {
          // not remembered, still applied
        }
        document.documentElement.lang = next
        // The screen keeps its language until the new one has arrived.
        void loadLocale(next).then(() => setLocaleState(next))
      },
      t: (key, vars = {}) => {
        let out: string = messages[key]
        for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v))
        return out
      },
    }
    // `ready` changes what `loaded` holds for this locale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, ready])
  return <I18nContext value={value}>{ready ? children : null}</I18nContext>
}

export function useI18n(): I18n {
  const value = use(I18nContext)
  if (!value) throw new Error("useI18n outside I18nProvider")
  return value
}
