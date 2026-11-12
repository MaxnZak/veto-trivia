import { HttpApi, OpenApi } from "effect/http-api"
import { AdminGroup, BankGroup, ReportsGroup, StatsGroup, DemoGroup, ImagesGroup, InvitationGroup, MeGroup, PracticeGroup, SyncGroup, SystemGroup } from "./groups.ts"

export * from "./auth.ts"
export * from "./errors.ts"
export * from "./groups.ts"

/** The whole contract. The server implements it; the web app derives its client from it. */
export class Api extends HttpApi.make("vet-rounds")
  .add(SystemGroup)
  .add(MeGroup)
  .add(PracticeGroup)
  .add(InvitationGroup)
  .add(BankGroup)
  .add(DemoGroup)
  .add(ImagesGroup)
  .add(SyncGroup)
  .add(ReportsGroup)
  .add(StatsGroup)
  .add(AdminGroup)
  .prefix("/api")
  .annotateMerge(OpenApi.annotations({ title: "The Vet Rounds API" })) {}
