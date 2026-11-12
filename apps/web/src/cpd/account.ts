import type { QueryClient } from "@tanstack/react-query"
import { del } from "idb-keyval"
import { useEffect } from "react"
import { api } from "@/api/client"
import { forgetMe, useMe } from "@/api/queries"
import { gameStore } from "@/game/store"
import { useSession } from "@/lib/auth"
import { notify } from "@/lib/notice"
import { signOut } from "@/lib/supabase"
import { flushReports, reportOutbox } from "@/reports/outbox"
import { flushStats, statsOutbox } from "@/stats/outbox"
import { cpdStore } from "./store"
import { syncNow } from "./sync"

const RETRY_MS = 5 * 60_000

/**
 * Keeps the device's records in step with the practice signed in. Mounted once,
 * at the root: claims the copy for the practice (removing another practice's
 * first, SPEC CPT-33), then syncs on sign-in, when the network returns, when
 * the tab comes back, and every few minutes.
 */
export function useCpdAccount() {
  const session = useSession()
  const me = useMe(!!session)
  const practiceId = me.data?.membership?.practiceId ?? null
  const userId = session?.user.id ?? null

  // Reports on cards: any signed-in account, with or without a practice (SPEC ADM-50).
  useEffect(() => {
    if (!userId) return
    reportOutbox.claim(userId)
    statsOutbox.claim(userId)
    void flushReports()
    void flushStats()
    const flush = () => {
      void flushReports()
      void flushStats()
    }
    window.addEventListener("online", flush)
    const id = setInterval(flush, RETRY_MS)
    return () => {
      window.removeEventListener("online", flush)
      clearInterval(id)
    }
  }, [userId])

  useEffect(() => {
    if (!practiceId) return
    if (cpdStore.bindPractice(practiceId)) notify("cpd.foreignRemoved")
    void syncNow()
    const sync = () => void syncNow()
    const onVisible = () => document.visibilityState === "visible" && sync()
    window.addEventListener("online", sync)
    document.addEventListener("visibilitychange", onVisible)
    const id = setInterval(sync, RETRY_MS)
    return () => {
      window.removeEventListener("online", sync)
      document.removeEventListener("visibilitychange", onVisible)
      clearInterval(id)
    }
  }, [practiceId])
}

/** The full bank leaves the device with the account. Without IndexedDB (some private modes) idb-keyval throws at once: nothing to forget then. */
const forgetFullBank = async () => {
  try {
    await del("vet-rounds.cards.full")
  } catch {
    // no offline copy to remove
  }
}

/**
 * Sign out without losing a record (SPEC CPT-34): send first, and only wipe
 * the device copy once the server has it. The full bank leaves with the
 * account (SPEC DEM-05).
 */
export const signOutSafely = async (queryClient: QueryClient): Promise<void> => {
  const copy = cpdStore.get()
  const safe = copy.unsent.length === 0 || (await syncNow())
  // Reports stay on the device if they cannot go now; only this account will ever send them.
  await flushReports()
  await flushStats()
  if (safe) cpdStore.clear()
  if (gameStore.get()?.source === "full") gameStore.clear()
  await forgetFullBank()
  await signOut()
  forgetMe()
  queryClient.clear()
  notify(safe ? "cpd.signedOutSaved" : "cpd.signedOutKept")
}

/**
 * Delete one's own account (docs/spec/RGPD.md §4). The records go to the
 * server first: they belong to the practice and stay there. Then everything
 * this account left on the device is wiped, unsent records included, since
 * nobody could send them any more.
 */
export const deleteAccountSafely = async (queryClient: QueryClient): Promise<"deleted" | "close_practice_first"> => {
  if (cpdStore.get().unsent.length > 0) await syncNow()
  await flushReports()
  await flushStats()
  const { status } = await api((c) => c.me.deleteAccount())
  if (status !== "deleted") return status
  cpdStore.clear()
  gameStore.clear()
  await forgetFullBank()
  await signOut()
  forgetMe()
  queryClient.clear()
  notify("account.deleted")
  return status
}
