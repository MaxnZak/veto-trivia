import { Schema } from "effect"
import { Discipline } from "./discipline.ts"

export const Tier = Schema.Literals(["short", "standard", "marathon"])
export type Tier = typeof Tier.Type

export const Goal = Schema.Struct({ discipline: Discipline, points: Schema.Int })
export type Goal = typeof Goal.Type

/** A win condition: bank this many points in each listed discipline (SPEC §4.3). */
export const Challenge = Schema.Struct({
  id: Schema.String,
  tier: Tier,
  name: Schema.String,
  blurb: Schema.String,
  /** Measured average number of questions for a 4-player game. */
  estimatedQuestions: Schema.Int,
  goals: Schema.Array(Goal),
})
export type Challenge = typeof Challenge.Type

const every = (points: number): ReadonlyArray<Goal> =>
  (["cardio", "neuro", "infect", "git", "nephro", "endo", "emergency"] as const).map((discipline) => ({
    discipline,
    points,
  }))

/** The spread challenges (SPEC §4.3). */
export const CHALLENGES: ReadonlyArray<Challenge> = [
  {
    id: "ch-short-1",
    tier: "short",
    name: "Triage",
    blurb: "A little of everything that walks through the door.",
    estimatedQuestions: 21,
    goals: [
      { discipline: "emergency", points: 2 },
      { discipline: "cardio", points: 2 },
      { discipline: "neuro", points: 2 },
      { discipline: "nephro", points: 2 },
      { discipline: "git", points: 2 },
    ],
  },
  {
    id: "ch-short-2",
    tier: "short",
    name: "First Opinion",
    blurb: "Bread and butter general practice, with a cardiac twist.",
    estimatedQuestions: 22,
    goals: [
      { discipline: "cardio", points: 3 },
      { discipline: "git", points: 2 },
      { discipline: "endo", points: 2 },
      { discipline: "infect", points: 2 },
      { discipline: "emergency", points: 2 },
    ],
  },
  {
    id: "ch-short-3",
    tier: "short",
    name: "Ward Round",
    blurb: "Every discipline, none of them deeply.",
    estimatedQuestions: 31,
    goals: every(2),
  },
  {
    id: "ch-std-1",
    tier: "standard",
    name: "The Internist",
    blurb: "Master the slow burners.",
    estimatedQuestions: 34,
    goals: [
      { discipline: "endo", points: 4 },
      { discipline: "nephro", points: 4 },
      { discipline: "git", points: 4 },
      { discipline: "infect", points: 4 },
    ],
  },
  {
    id: "ch-std-2",
    tier: "standard",
    name: "The Critical Care Resident",
    blurb: "Everything is on fire and you are holding the extinguisher.",
    estimatedQuestions: 34,
    goals: [
      { discipline: "emergency", points: 6 },
      { discipline: "cardio", points: 4 },
      { discipline: "nephro", points: 4 },
      { discipline: "neuro", points: 3 },
    ],
  },
  {
    id: "ch-std-3",
    tier: "standard",
    name: "Ward Cover",
    blurb: "Four points in every discipline. The whole hospital is yours tonight.",
    estimatedQuestions: 63,
    goals: every(4),
  },
  {
    id: "ch-long-1",
    tier: "marathon",
    name: "The Diplomate",
    blurb: "Six points in every discipline. No shortcuts.",
    estimatedQuestions: 90,
    goals: every(6),
  },
  {
    id: "ch-long-2",
    tier: "marathon",
    name: "The Referral Clinician",
    blurb: "Cardiology and neurology to the hilt, with infectious disease on top. The original.",
    estimatedQuestions: 67,
    goals: [
      { discipline: "cardio", points: 11 },
      { discipline: "neuro", points: 11 },
      { discipline: "infect", points: 6 },
    ],
  },
]

/** One-discipline targets (SPEC §4.8). The discipline is chosen at setup. */
export const SoloTarget = Schema.Struct({
  id: Schema.String,
  tier: Tier,
  name: Schema.String,
  blurb: Schema.String,
  points: Schema.Int,
  estimatedQuestions: Schema.Int,
})
export type SoloTarget = typeof SoloTarget.Type

export const SOLO_TARGETS: ReadonlyArray<SoloTarget> = [
  {
    id: "solo-short",
    tier: "short",
    name: "Rotation",
    blurb: "A stint on one service. Long enough to find the gaps.",
    points: 16,
    estimatedQuestions: 20,
  },
  {
    id: "solo-standard",
    tier: "standard",
    name: "The Deep Dive",
    blurb: "One discipline, properly. The easy points will not carry you.",
    points: 24,
    estimatedQuestions: 33,
  },
  {
    id: "solo-marathon",
    tier: "marathon",
    name: "The Specialist",
    blurb: "Board-certified depth in a single subject. Bring coffee.",
    points: 44,
    estimatedQuestions: 70,
  },
]

/** The challenge a one-discipline game actually plays. */
export const soloChallenge = (target: SoloTarget, discipline: Discipline): Challenge => ({
  id: `${target.id}:${discipline}`,
  tier: target.tier,
  name: target.name,
  blurb: target.blurb,
  estimatedQuestions: target.estimatedQuestions,
  goals: [{ discipline, points: target.points }],
})

/** Displayed duration: questions × 1.5 min (SPEC SET-15). */
export const estimatedMinutes = (questions: number): number => Math.round(questions * 1.5)
