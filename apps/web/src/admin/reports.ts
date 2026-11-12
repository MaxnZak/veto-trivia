import type { CardReport } from "@vet-rounds/api"

/** Reports grouped by card, the most recent first (SPEC ADM-51, ADM-52). */
export const groupByCard = (reports: ReadonlyArray<CardReport>): Array<{ cardId: string; reports: Array<CardReport> }> => {
  const groups = new Map<string, Array<CardReport>>()
  for (const r of [...reports].sort((a, b) => b.createdAt - a.createdAt)) groups.set(r.cardId, [...(groups.get(r.cardId) ?? []), r])
  return [...groups].map(([cardId, list]) => ({ cardId, reports: list }))
}
