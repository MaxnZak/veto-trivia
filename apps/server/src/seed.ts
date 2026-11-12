import { Card, imageName, isPng } from "@vet-rounds/domain"
import { Effect, Schema } from "effect"
import { SqlClient } from "effect/sql"

/**
 * Load cards into the bank, inserting new ones and bumping the version of
 * changed ones. Runs with the privileged connection: only operators seed.
 */
export const seedCards = Effect.fn("seedCards")(function* (bank: "full" | "demo", input: unknown) {
  const sql = yield* SqlClient.SqlClient
  const cards = yield* Schema.decodeUnknownEffect(Schema.Array(Card))(input)
  for (let i = 0; i < cards.length; i += 200) {
    const [first, ...rest] = cards.slice(i, i + 200).map((c) => ({ id: c.id, bank, content: JSON.stringify(c) }))
    if (!first) break
    yield* sql`insert into cards ${sql.insert([first, ...rest])}
               on conflict (id) do update set content = excluded.content, version = cards.version + 1, updated_at = now()
               where cards.content is distinct from excluded.content`
  }
  return cards.length
})

/** Load card images by file name, replacing changed ones. Files that are not PNGs are skipped. */
export const seedImages = Effect.fn("seedImages")(function* (files: ReadonlyArray<{ readonly name: string; readonly bytes: Uint8Array }>) {
  const sql = yield* SqlClient.SqlClient
  let stored = 0
  for (const file of files) {
    const name = imageName(file.name)
    if (!name || !isPng(file.bytes)) continue
    yield* sql`insert into card_images (name, bytes, updated_by) values (${name}, ${file.bytes}, 'seed')
               on conflict (name) do update set bytes = excluded.bytes, updated_at = now(), updated_by = 'seed'
               where card_images.bytes is distinct from excluded.bytes`
    stored++
  }
  return stored
})
