import { BankName, Card, IMAGE_NAME, CardDraft, CardStatus, CardTally, CpdSession, Locale, REPORT_COMMENT_MAX, ReportReason, ReportStatus } from "@vet-rounds/domain"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"
import { Authentication } from "./auth.ts"
import { CardInvalid, Conflict, Forbidden, InvitationInvalid, NotFound } from "./errors.ts"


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
  /** When the owner has closed the practice: the day it will be deleted, in ms; null while it is open (docs/spec/RGPD.md §4). */
  closingAt: Schema.NullOr(Schema.Number),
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
    /** Delete one's own account; an owner closes the practice first (docs/spec/RGPD.md §4). */
    HttpApiEndpoint.post("deleteAccount", "/me/delete", { success: Schema.Struct({ status: Schema.Literals(["deleted", "close_practice_first"]) }) }),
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
    /** The owner closes the practice: deleted 30 days later unless reopened (docs/spec/RGPD.md §4). */
    HttpApiEndpoint.post("close", "/practice/close", { success: Me, error: Forbidden }),
    HttpApiEndpoint.post("reopen", "/practice/reopen", { success: Me, error: Forbidden }),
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

export const BankResponse = Schema.Struct({
  /** Changes whenever a card of this bank is published, edited or withdrawn. */
  version: Schema.String,
  /** null when the device already holds this version (it sent it as `version`). */
  cards: Schema.NullOr(Schema.Array(Card)),
})
export type BankResponse = typeof BankResponse.Type

/** The version the device holds, if any: the bank comes back only when it changed. */
const BankQuery = { version: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(100))) }

/** The full bank needs a practice (SPEC BAN-03). */
export class BankGroup extends HttpApiGroup.make("bank")
  .add(HttpApiEndpoint.get("full", "/bank", { query: BankQuery, success: BankResponse, error: Forbidden }))
  .middleware(Authentication) {}

/** The demo bank is public (SPEC DEM-01). */
export class DemoGroup extends HttpApiGroup.make("demo").add(HttpApiEndpoint.get("bank", "/bank/demo", { query: BankQuery, success: BankResponse })) {}

/* ---- card images (SPEC ADM-20) ------------------------------------------ */

const ImageName = Schema.String.check(Schema.isPattern(IMAGE_NAME))
const PngBody = Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array({ contentType: "image/png" }))

/** Public: an <img> sends no token, and a picture says little without its card. */
export class ImagesGroup extends HttpApiGroup.make("images").add(
  HttpApiEndpoint.get("get", "/images/:name", { params: { name: ImageName }, success: PngBody, error: NotFound }),
) {}

/* ---- CPD sessions and records (SPEC §7, TECH-SPEC §9) ---------------------- */

export const SyncPayload = Schema.Struct({
  sessions: Schema.Array(CpdSession).check(Schema.isMaxLength(200)),
  /** The `cursor` of the last sync this device received; absent, every readable session comes back. */
  since: Schema.optionalKey(Schema.NullOr(Schema.Number)),
})
export type SyncPayload = typeof SyncPayload.Type

export const SyncResponse = Schema.Struct({
  /** Every session the caller may read that changed since `since` (all of them without it), after merging what was sent. */
  sessions: Schema.Array(CpdSession),
  /** To send as `since` next time. */
  cursor: Schema.Number,
})
export type SyncResponse = typeof SyncResponse.Type

export class SyncGroup extends HttpApiGroup.make("sync")
  .add(HttpApiEndpoint.post("push", "/sync", { payload: SyncPayload, success: SyncResponse, error: Forbidden }))
  .middleware(Authentication) {}

/* ---- reports on cards (SPEC ADM-50..54) ------------------------------------ */

/** A report as made on the device. Its id makes sending it twice harmless. */
export const NewReport = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)),
  cardId: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(64)),
  /** The language the card was shown in. */
  lang: Locale,
  reason: ReportReason,
  comment: Schema.NullOr(Schema.String.check(Schema.isMaxLength(REPORT_COMMENT_MAX))),
  /** When it was made, possibly offline. */
  at: Schema.Number,
})
export type NewReport = typeof NewReport.Type

export const SendReports = Schema.Struct({ reports: Schema.Array(NewReport).check(Schema.isMaxLength(50)) })

/** Any signed-in player may report a card; who and from which practice come from the session (ADM-50, ADM-52). */
export class ReportsGroup extends HttpApiGroup.make("reports")
  .add(HttpApiEndpoint.post("send", "/reports", { payload: SendReports, success: Schema.Struct({ stored: Schema.Int }) }))
  .middleware(Authentication) {}

export const CardReport = Schema.Struct({
  id: Schema.String,
  cardId: Schema.String,
  cardVersion: Schema.Int,
  lang: Locale,
  reason: ReportReason,
  comment: Schema.NullOr(Schema.String),
  reporterName: Schema.NullOr(Schema.String),
  practiceName: Schema.NullOr(Schema.String),
  createdAt: Schema.Number,
  status: ReportStatus,
  handledBy: Schema.NullOr(Schema.String),
  handledAt: Schema.NullOr(Schema.Number),
})
export type CardReport = typeof CardReport.Type

/* ---- calibration counters (SPEC ADM-15..19) -------------------------------- */

export const CardCount = Schema.Struct({ cardId: Schema.String.check(Schema.isMaxLength(64)), ...CardTally.fields })
export type CardCount = typeof CardCount.Type

/** Counters from games, without any identity. The batch id makes a resend harmless (ADM-15, ADM-16). */
export const SendStats = Schema.Struct({
  batchId: Schema.String.check(Schema.isPattern(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)),
  cards: Schema.Array(CardCount).check(Schema.isMaxLength(500)),
})
export type SendStats = typeof SendStats.Type

export class StatsGroup extends HttpApiGroup.make("stats")
  .add(HttpApiEndpoint.post("send", "/stats", { payload: SendStats, success: Schema.Struct({ counted: Schema.Int }) }))
  .middleware(Authentication) {}

/** A card's totals for one stats version. */
export const CardStats = Schema.Struct({ cardId: Schema.String, statsVersion: Schema.Int, ...CardTally.fields })
export type CardStats = typeof CardStats.Type

/* ---- the admin space: the card bank (SPEC §6.4) ---------------------------- */

/** A card as an administrator sees it: its content plus where it stands. */
export const AdminCard = Schema.Struct({
  card: Card,
  bank: BankName,
  status: CardStatus,
  /** Bumped on every save; a save based on an older version is refused (two admins, one card). */
  version: Schema.Int,
  /** Moves on when the English wording changes; calibration counts from zero again (SPEC ADM-27). */
  statsVersion: Schema.Int,
  updatedAt: Schema.Number,
  updatedBy: Schema.NullOr(Schema.String),
})
export type AdminCard = typeof AdminCard.Type

/** One earlier state of a card, kept for good (SPEC ADM-27). */
export const CardVersion = Schema.Struct({
  version: Schema.Int,
  bank: BankName,
  status: CardStatus,
  card: Card,
  editedAt: Schema.Number,
  editedBy: Schema.NullOr(Schema.String),
})
export type CardVersion = typeof CardVersion.Type

export const SaveCard = Schema.Struct({ draft: CardDraft, status: CardStatus })
export type SaveCard = typeof SaveCard.Type

/** `version` is the one the edit started from. */
export const UpdateCard = Schema.Struct({ draft: CardDraft, status: CardStatus, version: Schema.Int })
export type UpdateCard = typeof UpdateCard.Type

export const SetCardStatus = Schema.Struct({ status: CardStatus, version: Schema.Int })
export const RevertCard = Schema.Struct({ to: Schema.Int, version: Schema.Int })

/** Administrators only, checked on the server and by the database (SPEC ADM-01). No practice data here (ADM-02). */
export class AdminGroup extends HttpApiGroup.make("admin")
  .add(
    HttpApiEndpoint.get("cards", "/admin/cards", { success: Schema.Array(AdminCard), error: Forbidden }),
    HttpApiEndpoint.post("createCard", "/admin/cards", { payload: SaveCard, success: AdminCard, error: [Forbidden, CardInvalid] }),
    HttpApiEndpoint.put("updateCard", "/admin/cards/:id", {
      params: { id: Schema.String },
      payload: UpdateCard,
      success: AdminCard,
      error: [Forbidden, NotFound, Conflict, CardInvalid],
    }),
    HttpApiEndpoint.post("setStatus", "/admin/cards/:id/status", { params: { id: Schema.String }, payload: SetCardStatus, success: AdminCard, error: [Forbidden, NotFound, Conflict] }),
    HttpApiEndpoint.get("history", "/admin/cards/:id/history", { params: { id: Schema.String }, success: Schema.Array(CardVersion), error: [Forbidden, NotFound] }),
    HttpApiEndpoint.post("revert", "/admin/cards/:id/revert", { params: { id: Schema.String }, payload: RevertCard, success: AdminCard, error: [Forbidden, NotFound, Conflict] }),
    HttpApiEndpoint.get("stats", "/admin/stats", { success: Schema.Array(CardStats), error: Forbidden }),
    HttpApiEndpoint.get("reports", "/admin/reports", { success: Schema.Array(CardReport), error: Forbidden }),
    HttpApiEndpoint.put("putImage", "/admin/images/:name", { params: { name: ImageName }, payload: PngBody, success: Schema.Struct({ name: Schema.String }), error: [Forbidden, CardInvalid] }),
    HttpApiEndpoint.post("setReportStatus", "/admin/reports/:id/status", {
      params: { id: Schema.String },
      payload: Schema.Struct({ status: ReportStatus }),
      success: CardReport,
      error: [Forbidden, NotFound],
    }),
  )
  .middleware(Authentication) {}
