import { NodeRuntime } from "@effect/platform-node"
import { Effect } from "effect"
import { readFileSync } from "node:fs"
import { PgLive } from "../db.ts"
import { seedCards } from "../seed.ts"

/** Import docs/spec/data into the bank: `DATABASE_URL=… pnpm --filter @vet-rounds/server seed:bank`. */
const read = (file: string): unknown => JSON.parse(readFileSync(new URL(`../../../../docs/spec/data/${file}`, import.meta.url), "utf8")).questions

Effect.gen(function* () {
  const full = yield* seedCards("full", read("questions.json"))
  const demo = yield* seedCards("demo", read("questions-demo.json"))
  yield* Effect.log(`seeded ${full} cards and ${demo} demo cards`)
}).pipe(Effect.provide(PgLive), NodeRuntime.runMain)
