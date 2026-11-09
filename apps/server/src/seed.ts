import { Card } from "@vet-rounds/domain"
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
