# @vet-rounds/engine

Every rule of the game (SPEC §4 and §5), as pure functions.

## API

- `startGame(setup, ctx)` → `{ ok, state }` or `{ ok: false, error }`.
- `act(state, action, ctx)` → the next state, or `IllegalAction` with a reason.
  The input state is never modified.
- Helpers for the UI: `progressOf`, `pointsHave`, `pointsNeeded`, `stealAhead`,
  `attemptOutcome`, `triesFor`, `answerGivenAway`.
- `Context` carries the bank, `random` and `now`. Tests use `seeded(n)`.

## Rules for changing it

- Each action lists the phases it is legal in (`requirePhase`). Refuse with a
  reason rather than ignoring an action.
- Inside a transition, work on the draft (`s`) and call helpers; never return early
  without leaving the phase consistent.
- The engine never sees card text: it works from `CardRef` only.
- Every rule change needs a test named after its requirement id in `test/`.
  `test/helpers.ts` provides a `Table` that plays a game step by step.
