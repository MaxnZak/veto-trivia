/*
 * Work that can wait for a quiet moment (SPEC TRV-12): planning the next
 * throw, building the dice of three.js. It is done in slices, between the
 * frames, so that nothing on screen ever waits for it.
 */

/** The share of a frame a slice may take where the browser cannot say when it is idle (Safari). */
const SLICE_MS = 6

/**
 * Calls `run` when the browser has nothing better to do, with how many
 * milliseconds are left of that quiet moment. Returns what calls it off.
 */
export const whenIdle = (run: (left: () => number) => void): (() => void) => {
  if (typeof requestIdleCallback === "function") {
    // Never put off for ever: a busy page still gets its turn.
    const id = requestIdleCallback((deadline) => run(() => deadline.timeRemaining()), { timeout: 400 })
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(() => {
    const until = performance.now() + SLICE_MS
    run(() => until - performance.now())
  }, 30)
  return () => clearTimeout(id)
}

/** The next quiet moment, as a promise. */
export const idle = (): Promise<void> => new Promise((resolve) => whenIdle(() => resolve()))
