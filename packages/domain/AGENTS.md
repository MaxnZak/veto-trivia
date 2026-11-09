# @vet-rounds/domain

The shapes of every piece of data, as Effect Schemas, plus the game's fixed
numbers (disciplines, colours and their points, challenges, rule presets).

- Every exported shape is a Schema; its type is `typeof X.Type`.
- No logic beyond tiny pure helpers (`personKey`, `presetOf`, `toCardRef`).
- No dependency except `effect`. Nothing here may touch time, randomness, storage or I/O.
- `Card` must keep decoding the real bank: `test/domain.test.ts` checks all 1,429 cards
  in `docs/spec/data/questions.json`. If you change `Card`, keep that test green.
- `GameState` is saved by the web app after every action. Changing its shape
  means bumping `version` and handling the old one.
