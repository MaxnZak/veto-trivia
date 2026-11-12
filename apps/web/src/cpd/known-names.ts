import { personKey } from "@vet-rounds/domain"
import { useMe, useMembers } from "@/api/queries"
import { useCpdCopy } from "./store"

/**
 * The names this practice already uses on its records, offered while typing a
 * player's name so that "A. Patel" does not become a second person beside
 * "Anita Patel" (SPEC D10, CPD-55). One spelling per person: the most recent.
 * A member sees their own name and their own records only (SPEC CPT-19).
 */
export function useKnownNames(enabled: boolean): ReadonlyArray<string> {
  const me = useMe(enabled)
  const owner = me.data?.membership?.role === "owner"
  const members = useMembers(enabled && owner)
  const copy = useCpdCopy()
  if (!enabled) return []

  const byKey = new Map<string, string>()
  const add = (name: string | undefined) => {
    const trimmed = name?.trim()
    if (trimmed && !byKey.has(personKey(trimmed))) byKey.set(personKey(trimmed), trimmed)
  }
  add(me.data?.membership?.displayName)
  for (const m of members.data ?? []) add(m.displayName)
  for (const s of [...copy.sessions].sort((a, b) => b.startedAt - a.startedAt)) for (const r of s.records) add(r.name)
  return [...byKey.values()].sort((a, b) => a.localeCompare(b))
}
