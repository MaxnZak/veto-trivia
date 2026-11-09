import { NodeHttpServer, NodeRuntime } from "@effect/platform-node"
import { Api } from "@vet-rounds/api"
import { Config, Effect, Layer } from "effect"
import { HttpRouter } from "effect/http"
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api"
import { createServer } from "node:http"
import { AuthenticationLive, CryptoLive, KeySetLive } from "./auth.ts"
import { Db, PgLive } from "./db.ts"
import { HandlersLive } from "./http.ts"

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

const Routes = Layer.mergeAll(ApiLive, HttpApiScalar.layer(Api, { path: "/api/docs" }))

const ServerLive = Layer.unwrap(
  Effect.map(Config.Int("PORT").pipe(Config.withDefault(4000)), (port) =>
    HttpRouter.serve(Routes).pipe(Layer.provide(NodeHttpServer.layer(createServer, { port }))),
  ),
)

Layer.launch(ServerLive).pipe(NodeRuntime.runMain)
