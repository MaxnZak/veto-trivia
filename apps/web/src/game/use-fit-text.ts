import { useLayoutEffect, type RefObject } from "react"
import { isCompact } from "./use-compact"

/** Font sizes tried for a question on a phone, largest first, in px (SPEC TRV-21). */
const SIZES = [24, 22, 20, 18, 16] as const

/**
 * On a phone, the question shrinks until the card holds it with its options:
 * a short question stays large, a long one gets smaller, down to 16 px; past
 * that the card scrolls. On a wide screen the text keeps its CSS size.
 * `box` is the card's scrolling content, `text` the question in it; `deps`
 * are what changes the content (the card, the language, the answer shown).
 */
/** Sets the question's size: the largest that fits on a phone, the CSS one elsewhere. */
const fit = (b: HTMLElement | null, t: HTMLElement | null) => {
  if (!b || !t) return
  if (!isCompact()) {
    t.style.fontSize = ""
    return
  }
  for (const size of SIZES) {
    t.style.fontSize = `${size}px`
    if (b.scrollHeight <= b.clientHeight + 1) return
  }
}

export function useFitText(box: RefObject<HTMLElement | null>, text: RefObject<HTMLElement | null>, deps: ReadonlyArray<unknown>) {
  useLayoutEffect(() => {
    const refit = () => fit(box.current, text.current)
    refit()
    window.addEventListener("resize", refit)
    return () => window.removeEventListener("resize", refit)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller lists what changes the content
  }, deps)
}
