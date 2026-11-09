import { Card, CpdSession } from "@vet-rounds/domain"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"
import { Authentication } from "./auth.ts"
import { Conflict, Forbidden, InvitationInvalid, NotFound } from "./errors.ts"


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

/* ---- the practice: invitations and members (SPEC CPT-11, CPT-16..18) ------- */

export const Invitation = Schema.Struct({ id: Schema.String, createdAt: Schema.Number, expiresAt: Schema.Number })
export type Invitation = typeof Invitation.Type

/** A link just made. Its secret is returned once and never stored in clear. */
export const NewInvitation = Schema.Struct({ ...Invitation.fields, token: Schema.String })
export type NewInvitation = typeof NewInvitation.Type

export const Member = Schema.Struct({
  userId: Schema.String,
  displayName: Schema.String,
  role: Schema.Literals(["owner", "member"]),
  joinedAt: Schema.Number,
})
export type Member = typeof Member.Type

export const AcceptInvitation = Schema.Struct({
  token: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
  /** The name on this person's CPD records (SPEC CPT-16). */
  displayName: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(18)),
})
export type AcceptInvitation = typeof AcceptInvitation.Type

/** What an invitation link shows before anyone signs in (SPEC CPT-16). */
export const InvitationPreview = Schema.Struct({ practiceName: Schema.String, expiresAt: Schema.Number })
export type InvitationPreview = typeof InvitationPreview.Type

/** The owner's tools; joining is open to anyone signed in with a valid link. */
export class PracticeGroup extends HttpApiGroup.make("practice")
  .add(
    HttpApiEndpoint.get("invitations", "/practice/invitations", { success: Schema.Array(Invitation), error: Forbidden }),
    HttpApiEndpoint.post("invite", "/practice/invitations", { success: NewInvitation, error: Forbidden }),
    HttpApiEndpoint.delete("revoke", "/practice/invitations/:id", {
      params: { id: Schema.String },
      success: HttpApiSchema.NoContent,
      error: [Forbidden, NotFound],
    }),
    HttpApiEndpoint.get("members", "/practice/members", { success: Schema.Array(Member), error: Forbidden }),
    HttpApiEndpoint.delete("removeMember", "/practice/members/:userId", {
      params: { userId: Schema.String },
      success: HttpApiSchema.NoContent,
      error: [Forbidden, NotFound],
    }),
    HttpApiEndpoint.post("join", "/invitations/accept", { payload: AcceptInvitation, success: Me, error: [InvitationInvalid, Conflict] }),
  )
  .middleware(Authentication) {}

/** Public: the link names its practice before the Google sign-in. */
export class InvitationGroup extends HttpApiGroup.make("invitation").add(
  HttpApiEndpoint.get("preview", "/invitations/:token", { params: { token: Schema.String }, success: InvitationPreview, error: InvitationInvalid }),
) {}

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
