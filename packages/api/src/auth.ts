import { Context, Schema } from "effect"
import { HttpApiMiddleware, HttpApiSecurity } from "effect/http-api"
import { Unauthorized } from "./errors.ts"

/** The person behind a verified Supabase access token. */
export const AuthUser = Schema.Struct({
  /** Supabase auth.users id (the token's `sub`). */
  userId: Schema.String,
  email: Schema.String,
})
export type AuthUser = typeof AuthUser.Type

export class CurrentUser extends Context.Service<CurrentUser, AuthUser>()("vet-rounds/CurrentUser") {}

/**
 * Every protected endpoint requires a Supabase access token as a bearer token
 * (TECH-SPEC §5.4). The server verifies it against the project's public keys.
 */
export class Authentication extends HttpApiMiddleware.Service<Authentication, { provides: CurrentUser; requires: never }>()(
  "vet-rounds/Authentication",
  {
    requiredForClient: true,
    security: { bearer: HttpApiSecurity.bearer },
    error: Unauthorized,
  },
) {}
