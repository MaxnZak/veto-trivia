import { CardInvalid, NotFound, type AuthUser } from "@vet-rounds/api"
import { IMAGE_MAX_BYTES, isPng } from "@vet-rounds/domain"
import { Clock, Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { Db } from "../db.ts"

/*
 * Card images, kept in the database (migration card_images). Anyone may read
 * one; only administrators write, checked here and by row level security.
 */
const KEEP_MS = 10 * 60_000
const KEEP_MAX = 64

export class Images extends Context.Service<
  Images,
  {
    readonly get: (name: string) => Effect.Effect<Uint8Array, NotFound>
    readonly put: (user: AuthUser, name: string, bytes: Uint8Array) => Effect.Effect<{ readonly name: string }, CardInvalid>
  }
>()("vet-rounds/Images") {
  static readonly layer = Layer.effect(
    Images,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db

      // A handful of pictures, read again and again by every device that loads the bank: kept in memory for a while.
      const kept = new Map<string, { readonly bytes: Uint8Array; readonly until: number }>()

      const get = Effect.fn("Images.get")(function* (name: string) {
        const now = yield* Clock.currentTimeMillis
        const hit = kept.get(name)
        if (hit && hit.until > now) return hit.bytes
        const [row] = yield* db.asUser(null, sql<{ bytes: Uint8Array }>`select bytes from card_images where name = ${name}`).pipe(Effect.orDie)
        if (!row) return yield* new NotFound({ message: "No such image." })
        if (kept.size >= KEEP_MAX) kept.delete(kept.keys().next().value ?? "")
        kept.set(name, { bytes: row.bytes, until: now + KEEP_MS })
        return row.bytes
      })

      const put = Effect.fn("Images.put")(function* (user: AuthUser, name: string, bytes: Uint8Array) {
        if (!isPng(bytes) || bytes.length > IMAGE_MAX_BYTES) return yield* new CardInvalid({ message: "The image must be a PNG of at most 3 MB.", issues: [] })
        yield* db
          .asUser(
            user.userId,
            sql`insert into card_images (name, bytes, updated_by) values (${name}, ${bytes}, ${user.email})
                on conflict (name) do update set bytes = excluded.bytes, updated_at = now(), updated_by = excluded.updated_by`,
          )
          .pipe(Effect.orDie)
        kept.delete(name)
        return { name }
      })

      return Images.of({ get, put })
    }),
  )
}
