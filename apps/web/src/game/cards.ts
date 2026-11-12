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
interface Kept {
  /** The server's version of these cards; absent in a copy kept before versions existed. */
  readonly version: string | null
  readonly cards: ReadonlyArray<Card>
}

const keep = async (key: string, value: { readonly version: string; readonly cards: ReadonlyArray<Card> }): Promise<void> => {
  try {
    await set(key, value)
  } catch {
    // no offline copy this time
  }
}
const kept = async (key: string): Promise<Kept | null> => {
  let raw: unknown
  try {
    raw = await get(key)
  } catch {
    return null
  }
  // Older copies were the bare array of cards.
  const copy = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as { readonly version?: unknown; readonly cards?: unknown }) : null
  const cards = decodeCards(copy ? copy.cards : raw)
  if (!cards) return null
  const version = typeof copy?.version === "string" ? copy.version : null
  return { version, cards }
}

/** How long a device that holds a bank waits for the server before playing with its own copy. */
const PATIENCE_MS = 4000
const IMAGES_AT_ONCE = 3

const idle = (): Promise<void> =>
  new Promise((resolve) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => resolve(), { timeout: 2000 })
    else setTimeout(resolve, 200)
  })

/** Whether the service worker already holds this picture. */
const cached = async (url: string): Promise<boolean> => {
  try {
    return typeof caches !== "undefined" && (await caches.match(url)) !== undefined
  } catch {
    return false
  }
}

/**
 * Ask for every card picture not yet kept, so the service worker keeps them
 * for an offline game: when the page is idle, a few at a time, so they never
 * compete with what the table is waiting for.
 */
const warmImages = async (cards: ReadonlyArray<Card>) => {
  const urls = [...new Set(cards.map((c) => imageUrl(c.image)).filter((u): u is string => u !== null))]
  await idle()
  const next = async (): Promise<void> => {
    const url = urls.shift()
    if (!url) return
    if (!(await cached(url))) await fetch(url).catch(() => undefined)
    return next()
  }
  await Promise.all(Array.from({ length: IMAGES_AT_ONCE }, next))
}

/**
 * The bank, kept in IndexedDB so a game can start without network (SPEC CPT-35).
 * The device sends the version it holds: the cards travel only when they
 * changed. A device holding a copy does not wait long for a slow network:
 * it plays with its copy, and the answer, when it comes, is kept for next time.
 */
const loadCards = async (source: BankSource): Promise<ReadonlyArray<Card>> => {
  const key = `vet-rounds.cards.${source}`
  const held = await kept(key)
  const query = held?.version ? { version: held.version } : {}
  const asked = api((c) => (source === "full" ? c.bank.full({ query }) : c.demo.bank({ query }))).then((answer) => {
    if (answer.cards === null) return held?.cards ?? null
    void keep(key, { version: answer.version, cards: answer.cards })
    void warmImages(answer.cards)
    return answer.cards
  })
  // When the copy wins the race, a late failure is nobody's to handle.
  asked.catch(() => undefined)
  try {
    const cards = held ? await Promise.race([asked, new Promise<null>((resolve) => setTimeout(() => resolve(null), PATIENCE_MS))]) : await asked
    if (cards) return cards
    if (held) return held.cards
  } catch (error) {
    if (held) return held.cards
    throw error
  }
  // The server said "unchanged" about a copy this device no longer has: ask for the whole bank.
  const answer = await api((c) => (source === "full" ? c.bank.full({ query: {} }) : c.demo.bank({ query: {} })))
  if (!answer.cards) throw new Error("empty bank answer")
  void keep(key, { version: answer.version, cards: answer.cards })
  return answer.cards
}

export interface CardsData {
  readonly cards: ReadonlyArray<Card>
  readonly byId: ReadonlyMap<string, Card>
  /** What the engine deals from. */
  readonly bank: Bank
}

export const cardsKey = (source: BankSource) => ["cards", source] as const

export function useCards(source: BankSource, enabled = true) {
  // offlineFirst: the query runs even when the browser says it is offline, so the device's copy answers.
  const query = useQuery({ queryKey: cardsKey(source), queryFn: () => loadCards(source), staleTime: Infinity, enabled, networkMode: "offlineFirst" })
  const data = useMemo<CardsData | undefined>(() => {
    if (!query.data) return undefined
    return { cards: query.data, byId: new Map(query.data.map((c) => [c.id, c])), bank: makeBank(query.data.map(toCardRef)) }
  }, [query.data])
  return { ...query, data }
}
