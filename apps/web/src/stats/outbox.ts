import type { CardCount } from "@vet-rounds/api"
import { addTally, emptyTally, type CardTally } from "@vet-rounds/domain"
import type { TallyTick } from "@vet-rounds/engine"
import { api } from "@/api/client"
import { deferredWrite } from "@/lib/persist"
import { accessToken } from "@/lib/supabase"

/*
 * Calibration counters from games on this device (SPEC ADM-15). They add up
 * locally and leave in batches, offline included. A batch keeps its id until
 * the server has it, so a resend after a lost answer is never counted twice.
 * Counters carry no identity; they are still dropped if another account
 * signs in, so they are only ever sent under the one that played.
 */

interface Batch {
  readonly batchId: string
  readonly cards: ReadonlyArray<CardCount>
}
interface StatsOutbox {
  readonly userId: string | null
  /** Being sent; resent as is until acknowledged. */
  readonly pending: Batch | null
  /** Gathered since. */
  readonly counts: Readonly<Record<string, CardTally>>
}

const KEY = "vet-rounds.stats.v1"
const EMPTY: StatsOutbox = { userId: null, pending: null, counts: {} }
const BATCH = 500

const read = (): StatsOutbox => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as StatsOutbox | null
    return raw && typeof raw.counts === "object" ? raw : EMPTY
  } catch {
    return EMPTY
  }
}

let current: StatsOutbox = typeof localStorage === "undefined" ? EMPTY : read()

const persist = () => {
  try {
    if (current.pending || Object.keys(current.counts).length) localStorage.setItem(KEY, JSON.stringify(current))
    else localStorage.removeItem(KEY)
  } catch {
    // storage unavailable: counters live in memory until sent
  }
}
const saving = deferredWrite(persist)

/** Saved off the tap path, in the same idle write as the game (flushed when the page is hidden or closed). */
const write = (next: StatsOutbox) => {
  current = next
  saving.request()
}

export const statsOutbox = {
  get: (): StatsOutbox => current,

  /** Add what an action taught about the cards. */
  record: (userId: string, ticks: ReadonlyArray<TallyTick>) => {
    if (!ticks.length) return
    const base = current.userId === userId ? current : { ...EMPTY, userId }
    const counts = { ...base.counts }
    for (const t of ticks) counts[t.cardId] = addTally(counts[t.cardId] ?? emptyTally(), { ...emptyTally(), [t.field]: 1 })
    write({ ...base, userId, counts })
  },

  claim: (userId: string) => {
    if (current.userId !== userId) write(current.userId === null ? { ...current, userId } : { ...EMPTY, userId })
  },
}

let inflight: Promise<boolean> | null = null

/** Send what has been gathered. Resolves true once nothing is waiting. */
export const flushStats = (): Promise<boolean> => {
  inflight ??= (async () => {
    try {
      for (;;) {
        if (!current.pending) {
          const entries = Object.entries(current.counts)
          if (!entries.length) return true
          const taken = entries.slice(0, BATCH)
          const rest = Object.fromEntries(entries.slice(BATCH))
          write({ ...current, pending: { batchId: crypto.randomUUID(), cards: taken.map(([cardId, t]) => ({ cardId, ...t })) }, counts: rest })
        }
        const pending = current.pending
        if (!pending || !current.userId || !(await accessToken())) return false
        await api((c) => c.stats.send({ payload: pending }))
        write({ ...current, pending: null })
      }
    } catch {
      return false
    } finally {
      inflight = null
    }
  })()
  return inflight
}

let timer: ReturnType<typeof setTimeout> | undefined
/** Send a little later, once, however many actions come in: games are not held up by the network. */
export const requestStatsFlush = (delayMs = 15_000) => {
  clearTimeout(timer)
  timer = setTimeout(() => void flushStats(), delayMs)
}

/**
 * Whose game counts for calibration: a signed-in player's game on the full
 * bank. The demo and administrators' games never count (SPEC ADM-15).
 * Returns the account to count under, or null.
 */
export const countingAccount = (source: "full" | "demo" | undefined, userId: string | null, isAdmin: boolean | undefined): string | null =>
  source === "full" && userId !== null && isAdmin === false ? userId : null
