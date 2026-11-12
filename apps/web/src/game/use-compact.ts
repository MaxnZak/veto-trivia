import { useSyncExternalStore } from "react"

/*
 * Is this a phone-wide screen? Below Tailwind's `lg` the table has no side
 * tray (routes/game.tsx): the dice are thrown where the card lies
 * (components/phone-table.tsx). Where the browser cannot say (tests), it is
 * a wide screen.
 */
const WIDE = "(min-width: 64rem)"

export const isCompact = (): boolean => typeof matchMedia === "function" && !matchMedia(WIDE).matches

const watch = (tell: () => void): (() => void) => {
  if (typeof matchMedia !== "function") return () => undefined
  const query = matchMedia(WIDE)
  // Asked for gently: an old browser, or a stand-in for one, may have a `matchMedia` that cannot be listened to.
  query.addEventListener?.("change", tell)
  return () => query.removeEventListener?.("change", tell)
}

export const useCompact = (): boolean => useSyncExternalStore(watch, isCompact, () => false)
