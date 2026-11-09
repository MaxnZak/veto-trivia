import { Api, CurrentUser, Forbidden } from "@vet-rounds/api"
import { Effect, Layer } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { Bank } from "./features/bank.ts"
import { Profiles } from "./features/me.ts"
import { Sync } from "./features/sync.ts"

/** Handlers stay thin: read the caller, call one service, return. */

const requirePractice = (user: { readonly userId: string; readonly email: string }) =>
  Effect.gen(function* () {
    const me = yield* (yield* Profiles).me(user)
    if (!me.membership) return yield* new Forbidden({ message: "Create or join a practice first." })
    return me
  })

const SystemHandlers = HttpApiBuilder.group(Api, "system", (handlers) => Effect.succeed(handlers.handleAll({ health: () => Effect.void })))

const MeHandlers = HttpApiBuilder.group(
  Api,
  "me",
  Effect.fn(function* (handlers) {
    const profiles = yield* Profiles
    return handlers.handleAll({
      get: () => Effect.flatMap(CurrentUser, profiles.me),
      createPractice: ({ payload }) => Effect.flatMap(CurrentUser, (user) => profiles.createPractice(user, payload)),
    })
  }),
)

const BankHandlers = HttpApiBuilder.group(
  Api,
  "bank",
  Effect.fn(function* (handlers) {
    const bank = yield* Bank
    const profiles = yield* Profiles
    return handlers.handleAll({
      full: () =>
        Effect.gen(function* () {
          const user = yield* CurrentUser
          yield* requirePractice(user).pipe(Effect.provideService(Profiles, profiles))
          return { cards: yield* bank.full(user.userId) }
        }),
    })
  }),
)

const DemoHandlers = HttpApiBuilder.group(
  Api,
  "demo",
  Effect.fn(function* (handlers) {
    const bank = yield* Bank
    return handlers.handleAll({ bank: () => Effect.map(bank.demo, (cards) => ({ cards })) })
  }),
)

const SyncHandlers = HttpApiBuilder.group(
  Api,
  "sync",
  Effect.fn(function* (handlers) {
    const sync = yield* Sync
    const profiles = yield* Profiles
    return handlers.handleAll({
      push: ({ payload }) =>
        Effect.gen(function* () {
          const user = yield* CurrentUser
          yield* requirePractice(user).pipe(Effect.provideService(Profiles, profiles))
          return { sessions: yield* sync.push(user.userId, payload.sessions) }
        }),
    })
  }),
)

/** Every handler group, needing a Db and the Authentication middleware. */
export const HandlersLive = Layer.mergeAll(SystemHandlers, MeHandlers, BankHandlers, DemoHandlers, SyncHandlers).pipe(
  Layer.provide([Profiles.layer, Bank.layer, Sync.layer]),
)
