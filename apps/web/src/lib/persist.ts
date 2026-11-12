/*
 * Storage writes kept off the tap path. A change is applied in memory and told
 * to the screen at once; the write to localStorage waits for an idle moment,
 * and several changes in a row make one write. Pending writes are flushed
 * synchronously when the page is hidden or closed, so a crash or a closed tab
 * loses nothing that was on screen.
 */

type Idle = (cb: () => void, opts?: { timeout: number }) => number

const pending = new Set<() => void>()
let scheduled = false

const runAll = () => {
  scheduled = false
  const writes = [...pending]
  pending.clear()
  for (const w of writes) w()
}

const schedule = () => {
  if (scheduled) return
  scheduled = true
  const idle = (globalThis as { requestIdleCallback?: Idle }).requestIdleCallback
  if (idle) idle(runAll, { timeout: 500 })
  else setTimeout(runAll, 16)
}

let listening = false
const listen = () => {
  if (listening || typeof window === "undefined") return
  listening = true
  window.addEventListener("pagehide", flushWrites)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushWrites()
  })
}

/** Run every write still waiting, now. Also useful to tests that read storage right after an action. */
export const flushWrites = () => {
  if (pending.size) runAll()
}

/**
 * A storage write for one key: `request()` asks for the latest value to be
 * written soon, `cancel()` drops a write still waiting (when the caller writes
 * synchronously instead).
 */
export const deferredWrite = (write: () => void) => {
  listen()
  return {
    request: () => {
      pending.add(write)
      schedule()
    },
    cancel: () => {
      pending.delete(write)
    },
  }
}
