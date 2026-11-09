import { POINTS, type Discipline, type GameState, type Player } from "@vet-rounds/domain"

export interface GoalProgress {
  readonly discipline: Discipline
  readonly need: number
  /** Points banked, capped at the goal: overshooting is free but never carries over. */
  readonly have: number
  readonly done: boolean
}

export const progressOf = (state: GameState, player: Player): ReadonlyArray<GoalProgress> =>
  state.challenge.goals.map((goal) => {
    const raw = player.cards
      .filter((card) => card.discipline === goal.discipline)
      .reduce((sum, card) => sum + POINTS[card.difficulty], 0)
    return { discipline: goal.discipline, need: goal.points, have: Math.min(raw, goal.points), done: raw >= goal.points }
  })

export const isComplete = (state: GameState, player: Player): boolean =>
  progressOf(state, player).every((goal) => goal.done)

export const pointsHave = (state: GameState, player: Player): number =>
  progressOf(state, player).reduce((sum, goal) => sum + goal.have, 0)

export const pointsNeeded = (state: GameState): number =>
  state.challenge.goals.reduce((sum, goal) => sum + goal.points, 0)
