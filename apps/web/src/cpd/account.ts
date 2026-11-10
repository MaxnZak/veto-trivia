import type { QueryClient } from "@tanstack/react-query"
import { del } from "idb-keyval"
import { useEffect } from "react"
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
  await del("vet-rounds.cards.full").catch(() => undefined)
  await signOut()
  forgetMe()
  queryClient.clear()
  notify(safe ? "cpd.signedOutSaved" : "cpd.signedOutKept")
}
