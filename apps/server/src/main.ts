import { NodeHttpServer, NodeRuntime } from "@effect/platform-node"
import { Api } from "@vet-rounds/api"
import { ByteSize, Config, Effect, Layer } from "effect"
import { HttpIncomingMessage, HttpMiddleware, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api"
import { createServer } from "node:http"
import { AuthenticationLive, CryptoLive, KeySetLive } from "./auth.ts"
import { Db, PgLive } from "./db.ts"
import { HandlersLive } from "./http.ts"
import { RetentionLive } from "./retention.ts"

/*
 * Environment (TECH-SPEC §11):
 *   DATABASE_URL        Postgres (Supabase), connecting with a role that may SET ROLE vet_app
 *   SUPABASE_URL        e.g. https://xyz.supabase.co (issuer is <url>/auth/v1)
 *   SUPABASE_JWKS_URL   <url>/auth/v1/.well-known/jwks.json
 *   PORT                default 4000
 */

export const ApiLive = HttpApiBuilder.layer(Api, { openapiPath: "/api/openapi.json" }).pipe(
  Layer.provide(HandlersLive),
  Layer.provide(AuthenticationLive),
  Layer.provide([KeySetLive, CryptoLive]),
  Layer.provide(Db.layer),
  Layer.provide(PgLive),
)

/** Card pictures: their name changes with every upload, so a device keeps one for a day without asking again. */
const IMAGE_CACHE = "public, max-age=86400, stale-while-revalidate=604800"
const IMAGE_PATH = "/api/images/"
/** A request body is read whole before it is checked: bounded, a little over a 3 MB picture for its route. */
const BODY_MAX = ByteSize.megabytes(1)
const IMAGE_BODY_MAX = ByteSize.megabytes(4)

/** Every response: compressed when it is text (the bank is ~2 MB of JSON, ~0.5 MB gzipped), with bounded request bodies. */
const Global = HttpRouter.middleware(
  (app) =>
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest
      const image = request.url.startsWith(IMAGE_PATH) || request.url.startsWith("/api/admin/images/")
      const response = yield* app.pipe(
        Effect.provideService(HttpIncomingMessage.MaxBodySize, image ? IMAGE_BODY_MAX : BODY_MAX),
        HttpMiddleware.compression(),
      )
      return request.method === "GET" && request.url.startsWith(IMAGE_PATH) && response.status === 200
        ? HttpServerResponse.setHeader(response, "cache-control", IMAGE_CACHE)
        : response
    }),
  { global: true },
)

const Routes = Layer.mergeAll(ApiLive, HttpApiScalar.layer(Api, { path: "/api/docs" }), Global)

/** The daily retention purge, on the same database connection (docs/spec/RGPD.md §8). */
const Retention = RetentionLive.pipe(Layer.provide(PgLive))

const ServerLive = Layer.unwrap(
  Effect.map(Config.Int("PORT").pipe(Config.withDefault(4000)), (port) =>
    Layer.merge(HttpRouter.serve(Routes).pipe(Layer.provide(NodeHttpServer.layer(createServer, { port }))), Retention),
  ),
)

Layer.launch(ServerLive).pipe(NodeRuntime.runMain)
