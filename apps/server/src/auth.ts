import { Authentication, CurrentUser, Unauthorized } from "@vet-rounds/api"
import { Config, Effect, Layer, Schema } from "effect"
import { SecureRandom, Signature } from "effect/crypto"
import { FetchHttpClient } from "effect/http"
import { Jwks, Jwt } from "effect/jose"

/** The claims we rely on in a Supabase access token. */
const Claims = Schema.Struct({ sub: Schema.String, email: Schema.optionalKey(Schema.String) })

/**
 * Verifies the Supabase access token on every protected request (TECH-SPEC §5.4):
 * signature against the project's public keys, issuer, audience and expiry.
 */
export const AuthenticationLive = Layer.effect(
  Authentication,
  Effect.gen(function* () {
    const supabaseUrl = yield* Config.String("SUPABASE_URL")
    const issuer = `${supabaseUrl.replace(/\/$/, "")}/auth/v1`
    const services = yield* Effect.context<Jwks.Jwks | Signature.Signature>()

    return Authentication.of({
      bearer: Effect.fn("Authentication.bearer")(function* (httpEffect, { credential }) {
        const verified = yield* Jwt.verifyWithKeySet(Claims, credential, {
          issuer,
          audience: "authenticated",
          requiredClaims: ["sub", "exp"],
          // Supabase signs access tokens with ES256 (asymmetric JWT signing keys).
          algorithms: ["ES256", "RS256"],
        }).pipe(
          Effect.provideContext(services),
          Effect.mapError(() => new Unauthorized({ message: "Sign in again." })),
        )
        return yield* Effect.provideService(httpEffect, CurrentUser, {
          userId: verified.claims.sub,
          email: verified.claims.email ?? "",
        })
      }),
    })
  }),
)

/**
 * The project's public keys. An https URL (a Supabase project) is fetched and
 * cached; the local Supabase stack serves http, so it is read once at start-up.
 */
export const KeySetLive = Layer.unwrap(
  Effect.gen(function* () {
    const url = yield* Config.String("SUPABASE_JWKS_URL")
    if (url.startsWith("https://")) {
      return Jwks.layerRemote({ url }).pipe(
        Layer.provide(FetchHttpClient.layer),
        Layer.provide(Layer.succeed(FetchHttpClient.RequestInit, { redirect: "manual" })),
      )
    }
    const keySet = yield* Effect.tryPromise(() => fetch(url).then((r) => r.json())).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Jwks.KeySet)))
    return Jwks.layerLocal(keySet)
  }),
)

export const CryptoLive = Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))

