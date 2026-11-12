import { useSyncExternalStore } from "react"

/*
 * The two themes of the Tapis direction: the felt (default) and the light
 * theme, the card first. The felt is the default on every device: a phone in
 * light mode does not switch on its own, or most people would never see the
 * table. The choice is remembered on the device; index.html applies it before
 * the first paint so the page never flashes the other theme.
 */
export type Theme = "felt" | "light"

const KEY = "vet-rounds.theme"
const listeners = new Set<() => void>()

const read = (): Theme => (typeof document !== "undefined" && document.documentElement.classList.contains("light") ? "light" : "felt")

export const setTheme = (theme: Theme) => {
  document.documentElement.classList.toggle("light", theme === "light")
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // not remembered, still applied
  }
  for (const l of listeners) l()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useTheme = (): Theme => useSyncExternalStore(subscribe, read, () => "felt")
