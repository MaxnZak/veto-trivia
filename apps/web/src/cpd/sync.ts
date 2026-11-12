import { useSyncExternalStore } from "react"
import { api } from "@/api/client"
import { accessToken } from "@/lib/supabase"
import { cpdStore } from "./store"

/*
 * Sends the device's unsent sessions and brings back every session the person
 * may read (TECH-SPEC §9). It never blocks the game: it runs in the background
 * and its state is shown, so nobody files a pack missing last night (SPEC B12).
 */

export interface SyncStatus {
  readonly phase: "idle" | "syncing" | "failed"
  /** Last time the server acknowledged the copy. */
  readonly lastSyncedAt: number | null
}

let status: SyncStatus = { phase: "idle", lastSyncedAt: null }
const listeners = new Set<() => void>()
const setStatus = (next: SyncStatus) => {
  status = next
  for (const l of listeners) l()
}

/** Sessions per request; the server takes up to 200. */
const BATCH = 50

let inflight: Promise<boolean> | null = null
let queued: Promise<boolean> | null = null

const run = async (): Promise<boolean> => {
  const copy = cpdStore.get()
  // Only a copy claimed by the signed-in practice is ever sent (SPEC CPT-33).
  if (copy.practiceId === null || !(await accessToken())) return false
  const unsent = copy.sessions.filter((s) => copy.unsent.includes(s.id))
  const sending = unsent.slice(0, BATCH)
  const sent = new Map(sending.map((s) => [s.id, s.updatedAt]))
  setStatus({ ...status, phase: "syncing" })
  try {
    const response = await api((c) => c.sync.push({ payload: { sessions: sending, since: copy.cursor } }))
    // The practice may have changed while the request was in flight: drop the answer then.
    if (cpdStore.get().practiceId !== copy.practiceId) return false
    cpdStore.receive(response.sessions, sent, response.cursor)
    // A device that was offline for long sends the rest in further rounds.
    if (unsent.length > sending.length) return await run()
    setStatus({ phase: "idle", lastSyncedAt: Date.now() })
    return true
  } catch {
    setStatus({ ...status, phase: "failed" })
    return false
  }
}

/** Sync now. Resolves true when the server holds everything this device had. */
export const syncNow = (): Promise<boolean> => {
  if (!inflight) {
    inflight = run().finally(() => {
      inflight = null
    })
    return inflight
  }
  // Called during a sync: run once more afterwards, however many callers are waiting.
  queued ??= inflight.then(() => {
    queued = null
    return syncNow()
  })
  return queued
}

let timer: ReturnType<typeof setTimeout> | undefined
/** Sync shortly after a change, once, however many changes come in. */
export const requestSync = (delayMs = 1000) => {
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), delayMs)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useSyncStatus = (): SyncStatus => useSyncExternalStore(subscribe, () => status, () => status)
