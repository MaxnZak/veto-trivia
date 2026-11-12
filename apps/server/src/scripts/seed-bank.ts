import { NodeRuntime } from "@effect/platform-node"
import { Effect } from "effect"
import { readdirSync, readFileSync } from "node:fs"
import { PgLive } from "../db.ts"
import { seedCards, seedImages } from "../seed.ts"

/** Import docs/spec/data (cards and images) into the bank: `DATABASE_URL=… pnpm --filter @vet-rounds/server seed:bank`. */
const dataDir = new URL("../../../../docs/spec/data/", import.meta.url)
const images = () => readdirSync(new URL("images/", dataDir)).map((name) => ({ name, bytes: new Uint8Array(readFileSync(new URL(`images/${name}`, dataDir))) }))
const read = (file: string): unknown => JSON.parse(readFileSync(new URL(`../../../../docs/spec/data/${file}`, import.meta.url), "utf8")).questions

Effect.gen(function* () {
  const full = yield* seedCards("full", read("questions.json"))
  const demo = yield* seedCards("demo", read("questions-demo.json"))
  const pictures = yield* seedImages(images())
  yield* Effect.log(`seeded ${full} cards, ${demo} demo cards and ${pictures} images`)
}).pipe(Effect.provide(PgLive), NodeRuntime.runMain)
