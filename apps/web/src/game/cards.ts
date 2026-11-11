import { decodeCards, toCardRef, type Card } from "@vet-rounds/domain"
import { makeBank, type Bank } from "@vet-rounds/engine"
import { useQuery } from "@tanstack/react-query"
import { get, set } from "idb-keyval"
import { useMemo } from "react"
import { api } from "@/api/client"
import { imageUrl } from "@/components/game/card-image"

export type BankSource = "full" | "demo"

/*
 * The offline copy is a convenience, never a requirement: without IndexedDB
 * (some private browsing modes) idb-keyval throws before returning a promise,
 * so both calls are guarded, and the bank still loads from the network.
 */
const keep = async (key: string, cards: ReadonlyArray<Card>): Promise<void> => {
  try {
    await set(key, cards)
  } catch {
    // no offline copy this time
  }
}
const kept = async (key: string): Promise<unknown> => {
  try {
    return await get(key)
  } catch {
    return undefined
  }
}

/** Ask for every card picture once, so the service worker keeps them for an offline game. */
const warmImages = (cards: ReadonlyArray<Card>) => {
  for (const card of cards) {
    const url = imageUrl(card.image)
    if (url) void fetch(url).catch(() => undefined)
  }
}

/** The bank fetched from the API, kept in IndexedDB so a game can start without network (SPEC CPT-35). */
const loadCards = async (source: BankSource): Promise<ReadonlyArray<Card>> => {
  const key = `vet-rounds.cards.${source}`
  try {
    const { cards } = await api((c) => (source === "full" ? c.bank.full() : c.demo.bank()))
    await keep(key, cards)
    warmImages(cards)
    return cards
  } catch (error) {
    const cached = decodeCards(await kept(key))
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
