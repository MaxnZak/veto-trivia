import { Schema } from "effect"
import { Locale } from "./card.ts"

/** House rules chosen at setup (SPEC §3.3). */
export const HouseRules = Schema.Struct({
  monkeys: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 9 })),
  escapes: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 9 })),
  streakLimit: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 9 })),
  stealOnMiss: Schema.Boolean,
  timerSeconds: Schema.Literals([0, 30, 60, 90]),
  voiceAnswers: Schema.Boolean,
  /** "auto" listens in the card's own language. */
  voiceLanguage: Schema.Union([Schema.Literal("auto"), Locale]),
})
export type HouseRules = typeof HouseRules.Type

export const PRESETS = {
  relaxed: { monkeys: 3, escapes: 4, streakLimit: 3, stealOnMiss: true, timerSeconds: 0 },
  standard: { monkeys: 2, escapes: 3, streakLimit: 3, stealOnMiss: true, timerSeconds: 0 },
  competitive: { monkeys: 1, escapes: 1, streakLimit: 3, stealOnMiss: true, timerSeconds: 60 },
} as const satisfies Record<string, Pick<HouseRules, "monkeys" | "escapes" | "streakLimit" | "stealOnMiss" | "timerSeconds">>

export type PresetId = keyof typeof PRESETS | "custom"

export const DEFAULT_RULES: HouseRules = { ...PRESETS.standard, voiceAnswers: false, voiceLanguage: "auto" }

/** Which preset the rules match, or "custom" (SPEC SET-21). */
export const presetOf = (rules: HouseRules): PresetId => {
  for (const [id, preset] of Object.entries(PRESETS)) {
    if (
      rules.monkeys === preset.monkeys &&
      rules.escapes === preset.escapes &&
      rules.streakLimit === preset.streakLimit &&
      rules.stealOnMiss === preset.stealOnMiss &&
      rules.timerSeconds === preset.timerSeconds
    ) {
      return id as keyof typeof PRESETS
    }
  }
  return "custom"
}

/** Tries a player gets at one card when answering for themselves (SPEC REP-22, REP-25). */
export const TRIES = { open: 2, closed: 1 } as const
