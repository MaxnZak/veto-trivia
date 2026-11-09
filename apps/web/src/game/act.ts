import type { Action } from "@vet-rounds/engine"

/** Send an action to the engine. Screens never change the game any other way. */
export type Act = (action: Action) => void
