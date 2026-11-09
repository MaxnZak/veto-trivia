import { Card, CpdSession } from "@vet-rounds/domain"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"
import { Authentication } from "./auth.ts"
import { Conflict, Forbidden } from "./errors.ts"


/* ---- system ------------------------------------------------------------ */

export class SystemGroup extends HttpApiGroup.make("system", { topLevel: true }).add(
  HttpApiEndpoint.get("health", "/health", { success: HttpApiSchema.NoContent }),
) {}

/* ---- me and onboarding (SPEC CPT-04, TECH-SPEC §8) ---------------------- */

export const Membership = Schema.Struct({
  practiceId: Schema.String,
  practiceName: Schema.String,
  country: Schema.String,
  timeZone: Schema.String,
  role: Schema.Literals(["owner", "member"]),
  displayName: Schema.String,
})
export type Membership = typeof Membership.Type

export const Me = Schema.Struct({
  userId: Schema.String,
  email: Schema.String,
  isAdmin: Schema.Boolean,
  /** null until the person creates or joins a practice. */
  membership: Schema.NullOr(Membership),
})
export type Me = typeof Me.Type

export const CreatePractice = Schema.Struct({
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(120)),
  /** The name on this person's CPD records (SPEC SET-02). */
  displayName: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(18)),
  /** ISO 3166-1 alpha-2. */
  country: Schema.String.check(Schema.isPattern(/^[A-Z]{2}$/)),
  /** IANA zone; defaults from the country when omitted. */
  timeZone: Schema.optionalKey(Schema.String),
})
export type CreatePractice = typeof CreatePractice.Type

export class MeGroup extends HttpApiGroup.make("me")
  .add(
    HttpApiEndpoint.get("get", "/me", { success: Me }),
    HttpApiEndpoint.post("createPractice", "/practices", { payload: CreatePractice, success: Me, error: Conflict }),
  )
  .middleware(Authentication) {}

/* ---- the card bank (SPEC §6) --------------------------------------------- */

export const BankResponse = Schema.Struct({ cards: Schema.Array(Card) })
export type BankResponse = typeof BankResponse.Type

/** The full bank needs a practice (SPEC BAN-03). */
export class BankGroup extends HttpApiGroup.make("bank")
  .add(HttpApiEndpoint.get("full", "/bank", { success: BankResponse, error: Forbidden }))
  .middleware(Authentication) {}

/** The demo bank is public (SPEC DEM-01). */
export class DemoGroup extends HttpApiGroup.make("demo").add(HttpApiEndpoint.get("bank", "/bank/demo", { success: BankResponse })) {}

/* ---- CPD sessions and records (SPEC §7, TECH-SPEC §9) ---------------------- */

export const SyncPayload = Schema.Struct({ sessions: Schema.Array(CpdSession) })
export type SyncPayload = typeof SyncPayload.Type

export const SyncResponse = Schema.Struct({
  /** Every session the caller may read, after merging what was sent. */
  sessions: Schema.Array(CpdSession),
})
export type SyncResponse = typeof SyncResponse.Type

export class SyncGroup extends HttpApiGroup.make("sync")
  .add(HttpApiEndpoint.post("push", "/sync", { payload: SyncPayload, success: SyncResponse, error: Forbidden }))
  .middleware(Authentication) {}
