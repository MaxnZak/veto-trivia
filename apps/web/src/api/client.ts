import { Api, Authentication } from "@vet-rounds/api"
import { Cause, Context, Effect, Exit, Layer, ManagedRuntime, Option } from "effect"
import { FetchHttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient, HttpApiMiddleware } from "effect/http-api"
import { accessToken } from "@/lib/supabase"

/*
 * The typed API client, derived from the same contract the server implements.
 * Effect stays inside this folder (TECH-SPEC §6.2): the rest of the app calls
 * `api(...)`, which returns a plain Promise, through TanStack Query.
 */

class ApiClient extends Context.Service<ApiClient, HttpApiClient.ForApi<typeof Api>>()("web/ApiClient") {}

/** Attach the Supabase access token to every request, when signed in. */
const BearerFromSupabase = HttpApiMiddleware.layerClient(
  Authentication,
  Effect.fn(function* ({ next, request }) {
    const token = yield* Effect.promise(accessToken)
    return yield* next(token ? HttpClientRequest.bearerToken(request, token) : request)
  }),
)

/** Read `fetch` on every request rather than once, so a replaced or polyfilled fetch is always the one used. */
const LateFetch = Layer.succeed(FetchHttpClient.Fetch, (input, init) => globalThis.fetch(input, init))

const ClientLive = Layer.effect(ApiClient, HttpApiClient.make(Api, { baseUrl: globalThis.location?.origin ?? "http://localhost" })).pipe(
  Layer.provide(BearerFromSupabase),
  Layer.provide(FetchHttpClient.layer),
  Layer.provide(LateFetch),
)

const runtime = ManagedRuntime.make(ClientLive)

/** A failure the API declared (Unauthorized, Forbidden, NotFound, Conflict…) or a network problem. */
export class ApiError extends Error {
  readonly tag: string
  /** Why, when the error says (e.g. an InvitationInvalid is "expired", "revoked" or "unknown"). */
  readonly reason: string | null
  constructor(tag: string, message: string, reason: string | null = null) {
    super(message)
    this.tag = tag
    this.reason = reason
  }
}

/** Call the API: `api((c) => c.me.get())`. Resolves with the response, rejects with an ApiError. */
export const api = async <A, E>(call: (client: HttpApiClient.ForApi<typeof Api>) => Effect.Effect<A, E>): Promise<A> => {
  const exit = await runtime.runPromiseExit(Effect.flatMap(ApiClient, call))
  if (Exit.isSuccess(exit)) return exit.value
  const failure = Option.getOrUndefined(Cause.findErrorOption(exit.cause))
  if (failure && typeof failure === "object" && "_tag" in failure) {
    const message = "message" in failure && typeof failure.message === "string" ? failure.message : String(failure._tag)
    const reason = "reason" in failure && typeof failure.reason === "string" ? failure.reason : null
    throw new ApiError(String(failure._tag), message, reason)
  }
  throw new ApiError("Unexpected", Cause.pretty(exit.cause))
}
