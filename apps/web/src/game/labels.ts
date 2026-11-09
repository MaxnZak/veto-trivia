import { CHALLENGES, SOLO_TARGETS, type Challenge, type Difficulty, type Discipline, type Player } from "@vet-rounds/domain"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"

/** Translated names for the game's fixed vocabulary. */
export function useLabels() {
  const { t } = useI18n()
  const challengeKey = (id: string): string => {
    const base = id.split(":")[0] ?? id
    return [...CHALLENGES, ...SOLO_TARGETS].some((c) => c.id === base) ? base : "ch-short-1"
  }
  return {
    discipline: (d: Discipline) => t(`discipline.${d}` as MessageKey),
    difficulty: (d: Difficulty) => t(`difficulty.${d}` as MessageKey),
    challengeName: (c: Pick<Challenge, "id">) => t(`challenge.${challengeKey(c.id)}.name` as MessageKey),
    challengeBlurb: (c: Pick<Challenge, "id">) => t(`challenge.${challengeKey(c.id)}.blurb` as MessageKey),
    player: (players: ReadonlyArray<Player>, id: string | null) => players.find((p) => p.id === id)?.name ?? "?",
  }
}
