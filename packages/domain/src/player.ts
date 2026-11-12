export const MIN_PLAYERS = 1
export const MAX_PLAYERS = 15
export const PLAYER_NAME_MAX_LENGTH = 18

/**
 * Identity of a person across sessions: case, accents and spacing are ignored,
 * so "Anne-Marie" and "anne-marie " match while "A. Patel" and "Anita Patel" do not (SPEC CPD-55).
 */
export const personKey = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
