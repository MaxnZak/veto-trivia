import { Api, CurrentUser } from "@vet-rounds/api"
import { Effect, Layer } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { Admin } from "./features/admin.ts"
import { Bank } from "./features/bank.ts"
import { Images } from "./features/images.ts"
import { Profiles } from "./features/me.ts"
import { Reports } from "./features/reports.ts"
import { Stats } from "./features/stats.ts"
import { Practice } from "./features/practice.ts"
import { Sync } from "./features/sync.ts"

/** Handlers stay thin: read the caller, call one service, return. */

const SystemHandlers = HttpApiBuilder.group(Api, "system", (handlers) => Effect.succeed(handlers.handleAll({ health: () => Effect.void })))

const MeHandlers = HttpApiBuilder.group(
  Api,
  "me",
  Effect.fn(function* (handlers) {
    const profiles = yield* Profiles
    return handlers.handleAll({
      get: () => Effect.flatMap(CurrentUser, profiles.me),
      createPractice: ({ payload }) => Effect.flatMap(CurrentUser, (user) => profiles.createPractice(user, payload)),
      deleteAccount: () => Effect.flatMap(CurrentUser, profiles.deleteAccount),
    })
  }),
)

const PracticeHandlers = HttpApiBuilder.group(
  Api,
  "practice",
  Effect.fn(function* (handlers) {
    const practice = yield* Practice
    return handlers.handleAll({
      invitations: () => Effect.flatMap(CurrentUser, practice.invitations),
      invite: () => Effect.flatMap(CurrentUser, practice.invite),
      revoke: ({ params }) => Effect.flatMap(CurrentUser, (user) => practice.revoke(user, params.id)),
      members: () => Effect.flatMap(CurrentUser, practice.members),
      removeMember: ({ params }) => Effect.flatMap(CurrentUser, (user) => practice.removeMember(user, params.userId)),
      close: () => Effect.flatMap(CurrentUser, practice.close),
      reopen: () => Effect.flatMap(CurrentUser, practice.reopen),
      join: ({ payload }) => Effect.flatMap(CurrentUser, (user) => practice.join(user, payload)),
    })
  }),
)

const InvitationHandlers = HttpApiBuilder.group(
  Api,
  "invitation",
  Effect.fn(function* (handlers) {
    const practice = yield* Practice
    return handlers.handleAll({ preview: ({ params }) => practice.preview(params.token) })
  }),
)

const AdminHandlers = HttpApiBuilder.group(
  Api,
  "admin",
  Effect.fn(function* (handlers) {
    const admin = yield* Admin
    const images = yield* Images
    return handlers.handleAll({
      cards: () => Effect.flatMap(CurrentUser, admin.cards),
      createCard: ({ payload }) => Effect.flatMap(CurrentUser, (user) => admin.create(user, payload)),
      updateCard: ({ params, payload }) => Effect.flatMap(CurrentUser, (user) => admin.update(user, params.id, payload)),
      setStatus: ({ params, payload }) => Effect.flatMap(CurrentUser, (user) => admin.setStatus(user, params.id, payload)),
      history: ({ params }) => Effect.flatMap(CurrentUser, (user) => admin.history(user, params.id)),
      revert: ({ params, payload }) => Effect.flatMap(CurrentUser, (user) => admin.revert(user, params.id, payload)),
      stats: () => Effect.flatMap(CurrentUser, admin.stats),
      reports: () => Effect.flatMap(CurrentUser, admin.reports),
      setReportStatus: ({ params, payload }) => Effect.flatMap(CurrentUser, (user) => admin.setReportStatus(user, params.id, payload.status)),
      putImage: ({ params, payload }) => Effect.flatMap(CurrentUser, (user) => Effect.andThen(admin.requireAdmin(user), images.put(user, params.name, payload))),
    })
  }),
)

const ReportsHandlers = HttpApiBuilder.group(
  Api,
  "reports",
  Effect.fn(function* (handlers) {
    const reports = yield* Reports
    return handlers.handleAll({
      send: ({ payload }) => Effect.flatMap(CurrentUser, (user) => Effect.map(reports.send(user, payload.reports), (stored) => ({ stored }))),
    })
  }),
)

const StatsHandlers = HttpApiBuilder.group(
  Api,
  "stats",
  Effect.fn(function* (handlers) {
    const stats = yield* Stats
    return handlers.handleAll({ send: ({ payload }) => Effect.flatMap(CurrentUser, (user) => Effect.map(stats.send(user, payload), (counted) => ({ counted }))) })
  }),
)

const BankHandlers = HttpApiBuilder.group(
  Api,
  "bank",
  Effect.fn(function* (handlers) {
    const bank = yield* Bank
    return handlers.handleAll({ full: ({ query }) => Effect.flatMap(CurrentUser, (user) => bank.full(user, query.version)) })
  }),
)

const DemoHandlers = HttpApiBuilder.group(
  Api,
  "demo",
  Effect.fn(function* (handlers) {
    const bank = yield* Bank
    return handlers.handleAll({ bank: ({ query }) => bank.demo(query.version) })
  }),
)

const ImagesHandlers = HttpApiBuilder.group(
  Api,
  "images",
  Effect.fn(function* (handlers) {
    const images = yield* Images
    return handlers.handleAll({ get: ({ params }) => images.get(params.name) })
  }),
)

const SyncHandlers = HttpApiBuilder.group(
  Api,
  "sync",
  Effect.fn(function* (handlers) {
    const sync = yield* Sync
    return handlers.handleAll({ push: ({ payload }) => Effect.flatMap(CurrentUser, (user) => sync.push(user, payload.sessions, payload.since ?? null)) })
  }),
)

/** Every handler group, needing a Db and the Authentication middleware. */
export const HandlersLive = Layer.mergeAll(SystemHandlers, MeHandlers, PracticeHandlers, InvitationHandlers, AdminHandlers, ReportsHandlers, StatsHandlers, BankHandlers, DemoHandlers, ImagesHandlers, SyncHandlers).pipe(
  Layer.provide([Practice.layer, Admin.layer, Reports.layer, Stats.layer, Bank.layer, Images.layer, Sync.layer]),
  Layer.provideMerge(Profiles.layer),
)
