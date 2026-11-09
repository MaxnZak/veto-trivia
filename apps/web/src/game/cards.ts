import { decodeCards, toCardRef, type Card } from "@vet-rounds/domain"
import { makeBank, type Bank } from "@vet-rounds/engine"
import { useQuery } from "@tanstack/react-query"
import { get, set } from "idb-keyval"
import { useMemo } from "react"
import { api } from "@/api/client"

export type BankSource = "full" | "demo"

/** The bank fetched from the API, kept in IndexedDB so a game can start without network (SPEC CPT-35). */
const loadCards = async (source: BankSource): Promise<ReadonlyArray<Card>> => {
  const key = `vet-rounds.cards.${source}`
  try {
    const { cards } = await api((c) => (source === "full" ? c.bank.full() : c.demo.bank()))
    await set(key, cards).catch(() => undefined)
    return cards
  } catch (error) {
    const cached = decodeCards(await get(key).catch(() => undefined))
    if (cached) return cached
    throw error
  }
}

export interface CardsData {
  readonly cards: ReadonlyArray<Card>
  readonly byId: ReadonlyMap<string, Card>
  /** What the engine deals from. */
  readonly bank: Bank
}

export function useCards(source: BankSource, enabled = true) {
  const query = useQuery({ queryKey: ["cards", source], queryFn: () => loadCards(source), staleTime: Infinity, enabled })
  const data = useMemo<CardsData | undefined>(() => {
    if (!query.data) return undefined
    return { cards: query.data, byId: new Map(query.data.map((c) => [c.id, c])), bank: makeBank(query.data.map(toCardRef)) }
  }, [query.data])
  return { ...query, data }
}
