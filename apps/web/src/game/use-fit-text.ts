import { useLayoutEffect, type RefObject } from "react"
import { isCompact } from "./use-compact"

/** Font sizes tried for a question on a phone, largest first, in px (SPEC TRV-21). */
const SIZES = [24, 22, 20, 18, 16] as const

const fits = (b: HTMLElement, t: HTMLElement, size: number): boolean => {
  t.style.fontSize = `${size}px`
  return b.scrollHeight <= b.clientHeight + 1
}

/**
 * Sets the question's size: the largest that fits on a phone, the CSS one
 * elsewhere. A short question is tried at the largest size first (one layout);
 * otherwise the sizes left are halved until one fits, so a pass costs at most
 * three layouts. Past the smallest the card scrolls.
 */
const fit = (b: HTMLElement | null, t: HTMLElement | null) => {
  if (!b || !t) return
  if (!isCompact()) {
    t.style.fontSize = ""
    return
  }
  if (fits(b, t, SIZES[0])) return
  // The first index in 1..last whose size fits, or the last one.
  let lo = 1
  let hi = SIZES.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (fits(b, t, SIZES[mid] ?? SIZES[0])) hi = mid
    else lo = mid + 1
  }
  t.style.fontSize = `${SIZES[lo] ?? SIZES[0]}px`
}

/**
 * On a phone, the question shrinks until the card holds it with its options:
 * a short question stays large, a long one gets smaller, down to 16 px; past
 * that the card scrolls. On a wide screen the text keeps its CSS size.
 * `box` is the card's scrolling content, `text` the question in it; `deps`
 * are what changes the content (the card, the language, the answer shown).
 * It fits again, at most once a frame, when the box changes size or an image
 * in it loads.
 */
export function useFitText(box: RefObject<HTMLElement | null>, text: RefObject<HTMLElement | null>, deps: ReadonlyArray<unknown>) {
  useLayoutEffect(() => {
    const b = box.current
    const refit = () => fit(box.current, text.current)
    refit()
    if (!b) return
    let frame = 0
    const later = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        refit()
      })
    }
    // `load` does not bubble: caught on the way down, it tells when the card's image arrives.
    b.addEventListener("load", later, true)
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(later) : null
    if (observer) observer.observe(b)
    else window.addEventListener("resize", later)
    return () => {
      cancelAnimationFrame(frame)
      b.removeEventListener("load", later, true)
      if (observer) observer.disconnect()
      else window.removeEventListener("resize", later)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller lists what changes the content
  }, deps)
}
