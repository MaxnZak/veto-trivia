import { NodeRuntime } from "@effect/platform-node"
import { Effect } from "effect"
import { SqlClient } from "effect/sql"
import { readdirSync, readFileSync } from "node:fs"
import { PgLive } from "../db.ts"
import { seedCards, seedImages } from "../seed.ts"

/** Import docs/spec/data (cards and images) into the bank (`--if-empty`: only into an empty one): `DATABASE_URL=… pnpm --filter @vet-rounds/server seed:bank`. */
const dataDir = new URL("../../../../docs/spec/data/", import.meta.url)
const images = () => readdirSync(new URL("images/", dataDir)).map((name) => ({ name, bytes: new Uint8Array(readFileSync(new URL(`images/${name}`, dataDir))) }))
const read = (file: string): unknown => JSON.parse(readFileSync(new URL(`../../../../docs/spec/data/${file}`, import.meta.url), "utf8")).questions

Effect.gen(function* () {
  // `--if-empty`: leave a bank that already has cards alone (pnpm setup:local runs it every time).
  if (process.argv.includes("--if-empty")) {
    const sql = yield* SqlClient.SqlClient
    const [row] = yield* sql<{ n: number }>`select count(*)::int as n from cards`
    if ((row?.n ?? 0) > 0) return yield* Effect.log(`the bank already holds ${row?.n} cards: not seeded again (run seed:bank without --if-empty to overwrite)`)
  }
  const full = yield* seedCards("full", read("questions.json"))
  const demo = yield* seedCards("demo", read("questions-demo.json"))
  const pictures = yield* seedImages(images())
  yield* Effect.log(`seeded ${full} cards, ${demo} demo cards and ${pictures} images`)
}).pipe(Effect.provide(PgLive), NodeRuntime.runMain)
