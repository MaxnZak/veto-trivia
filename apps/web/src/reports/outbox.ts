import type { NewReport } from "@vet-rounds/api"
import { useSyncExternalStore } from "react"
import { api } from "@/api/client"
import { accessToken } from "@/lib/supabase"

/*
 * Reports waiting to be sent (SPEC ADM-50, TECH-SPEC §9). A report is kept on
 * the device first, so the game never waits for the network and nothing is
 * lost offline. The outbox belongs to the account that made the reports:
 * another account signing in on this device never sends them (SPEC CPT-33).
 */

interface Outbox {
  readonly userId: string | null
  readonly items: ReadonlyArray<NewReport>
}

const KEY = "vet-rounds.reports.v1"
const EMPTY: Outbox = { userId: null, items: [] }
const BATCH = 50
const listeners = new Set<() => void>()

const read = (): Outbox => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Outbox> | null
    return raw && Array.isArray(raw.items) ? { userId: typeof raw.userId === "string" ? raw.userId : null, items: raw.items } : EMPTY
  } catch {
    return EMPTY
  }
}

let current: Outbox = typeof localStorage === "undefined" ? EMPTY : read()

const write = (next: Outbox) => {
  current = next
  try {
    if (next.items.length || next.userId) localStorage.setItem(KEY, JSON.stringify(next))
    else localStorage.removeItem(KEY)
  } catch {
    // storage unavailable: the outbox lives in memory until it is sent
  }
  for (const l of listeners) l()
}

export const reportOutbox = {
  get: (): Outbox => current,
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  /** Keep a report made by this account. */
  add: (userId: string, report: NewReport) => {
    const items = current.userId === userId ? current.items : []
    write({ userId, items: [...items, report] })
  },

  /** The account now signed in. Reports left by another account are dropped, never sent under this one. */
  claim: (userId: string) => {
    if (current.userId !== userId) write({ userId, items: current.userId === null ? current.items : [] })
  },
}

let inflight: Promise<boolean> | null = null

/** Send what is waiting. Resolves true once the outbox is empty. */
export const flushReports = (): Promise<boolean> => {
  inflight ??= (async () => {
    try {
      while (current.items.length) {
        if (!current.userId || !(await accessToken())) return false
        const batch = current.items.slice(0, BATCH)
        await api((c) => c.reports.send({ payload: { reports: batch } }))
        const sent = new Set(batch.map((r) => r.id))
        write({ ...current, items: current.items.filter((r) => !sent.has(r.id)) })
      }
      return true
    } catch {
      return false
    } finally {
      inflight = null
    }
  })()
  return inflight
}

export const useReportOutbox = (): Outbox => useSyncExternalStore(reportOutbox.subscribe, reportOutbox.get, () => EMPTY)
