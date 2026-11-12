import { decodeCpdSessions, type CpdRecord, type CpdSession } from "@vet-rounds/domain"
import { editReflection, mergeRecord } from "@vet-rounds/cpd/edit"
import { useSyncExternalStore } from "react"

/*
 * The device's working copy of CPD sessions (SPEC CPT-30..34). Records are
 * written here first, so a lost connection never loses one, then sent to the
 * server by ./sync. The copy carries the practice it belongs to: another
 * practice signing in on the same device never receives it (CPT-33).
 */

export interface CpdCopy {
  /** The practice these sessions belong to; null until a signed-in practice claims them. */
  readonly practiceId: string | null
  /** Newest first. */
  readonly sessions: ReadonlyArray<CpdSession>
  /** Sessions changed on this device that the server has not acknowledged yet (CPT-32). */
  readonly unsent: ReadonlyArray<string>
  /** The server's cursor after the last sync: the next one brings back only what changed since (TECH-SPEC §9). */
  readonly cursor: number | null
}

const KEY = "vet-rounds.cpd.v1"
/** Kept apart: it moves on every sync, while the sessions, the big part, rarely change. */
const CURSOR_KEY = "vet-rounds.cpd.cursor.v1"
const EMPTY: CpdCopy = { practiceId: null, sessions: [], unsent: [], cursor: null }
const listeners = new Set<() => void>()

const read = (): CpdCopy => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<CpdCopy> | null
    const sessions = raw ? decodeCpdSessions(raw.sessions) : null
    if (!raw || !sessions) return EMPTY
    const cursor = Number(localStorage.getItem(CURSOR_KEY) ?? Number.NaN)
    return {
      practiceId: typeof raw.practiceId === "string" ? raw.practiceId : null,
      sessions,
      unsent: Array.isArray(raw.unsent) ? raw.unsent.filter((id): id is string => typeof id === "string") : [],
      cursor: Number.isFinite(cursor) ? cursor : null,
    }
  } catch {
    return EMPTY
  }
}

let current: CpdCopy = typeof localStorage === "undefined" ? EMPTY : read()

const write = (next: CpdCopy) => {
  const previous = current
  current = next
  try {
    // The sessions are rewritten only when they, the practice or the unsent list changed.
    if (next.sessions !== previous.sessions || next.practiceId !== previous.practiceId || next.unsent !== previous.unsent) {
      const kept = { practiceId: next.practiceId, sessions: next.sessions, unsent: next.unsent }
      if (next.sessions.length || next.practiceId) localStorage.setItem(KEY, JSON.stringify(kept))
      else localStorage.removeItem(KEY)
    }
    if (next.cursor === null) localStorage.removeItem(CURSOR_KEY)
    else if (next.cursor !== previous.cursor) localStorage.setItem(CURSOR_KEY, String(next.cursor))
  } catch {
    // storage full or unavailable: the copy lives in memory until the next sync
  }
  for (const l of listeners) l()
}

const newestFirst = (sessions: Iterable<CpdSession>) => [...sessions].sort((a, b) => b.startedAt - a.startedAt)
const withUnsent = (unsent: ReadonlyArray<string>, id: string) => (unsent.includes(id) ? unsent : [...unsent, id])

/** Two copies of one session: every record of either is kept, the newest reflection wins (CPT-31, CPD-42). */
export const mergeSession = (local: CpdSession, remote: CpdSession): CpdSession => {
  const records = new Map<string, CpdRecord>(local.records.map((r) => [r.recordId, r]))
  for (const r of remote.records) {
    const mine = records.get(r.recordId)
    records.set(r.recordId, mine ? mergeRecord(mine, r) : r)
  }
  return {
    ...local,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    records: [...records.values()].sort((a, b) => a.seat - b.seat),
  }
}

export const cpdStore = {
  get: (): CpdCopy => current,
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  /** A session just issued at the end of a game. */
  add: (session: CpdSession) =>
    write({ ...current, sessions: newestFirst([session, ...current.sessions.filter((s) => s.id !== session.id)]), unsent: withUnsent(current.unsent, session.id) }),

  /** The only edit a record accepts (SPEC CPD-31). */
  editReflection: (sessionId: string, recordId: string, text: string, now: number) => {
    const session = current.sessions.find((s) => s.id === sessionId)
    if (!session) return
    const next = editReflection(session, recordId, text, now)
    if (next.records.every((r, i) => r === session.records[i])) return
    write({ ...current, sessions: current.sessions.map((s) => (s.id === sessionId ? next : s)), unsent: withUnsent(current.unsent, sessionId) })
  },

  /**
   * What the server returned after a push. Sessions sent are acknowledged
   * unless they changed again while the request was in flight.
   */
  receive: (remote: ReadonlyArray<CpdSession>, sent: ReadonlyMap<string, number>, cursor: number | null = null) => {
    const byId = new Map(current.sessions.map((s) => [s.id, s]))
    // Judged on this device's own copy, before the server's changes are merged in.
    const unsent = current.unsent.filter((id) => {
      const sentAt = sent.get(id)
      return sentAt === undefined || (byId.get(id)?.updatedAt ?? 0) > sentAt
    })
    for (const r of remote) {
      const mine = byId.get(r.id)
      byId.set(r.id, mine ? mergeSession(mine, r) : r)
    }
    write({
      ...current,
      // Nothing came back: the same sessions, so nothing big to rewrite.
      sessions: remote.length ? newestFirst(byId.values()) : current.sessions,
      unsent: unsent.length === current.unsent.length ? current.unsent : unsent,
      cursor,
    })
  },

  /**
   * Claim the copy for the practice now signed in. If it belongs to another
   * practice, it is removed before anything is sent, and true is returned so
   * the screen can say so (SPEC CPT-33).
   */
  bindPractice: (practiceId: string): boolean => {
    if (current.practiceId === practiceId) return false
    const foreign = current.practiceId !== null && current.sessions.length > 0
    write(foreign ? { practiceId, sessions: [], unsent: [], cursor: null } : { ...current, practiceId, cursor: null })
    return foreign
  },

  /** After a confirmed sync on sign-out (SPEC CPT-34). */
  clear: () => write(EMPTY),
}

export const useCpdCopy = (): CpdCopy => useSyncExternalStore(cpdStore.subscribe, cpdStore.get, () => EMPTY)
