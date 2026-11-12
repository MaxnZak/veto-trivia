import { Schema } from "effect"

/* The few errors every endpoint may answer with. Messages are for people, never technical detail. */

export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", { message: Schema.String }, { httpApiStatus: 401 }) {}

export class Forbidden extends Schema.TaggedError<Forbidden>()("Forbidden", { message: Schema.String }, { httpApiStatus: 403 }) {}

export class NotFound extends Schema.TaggedError<NotFound>()("NotFound", { message: Schema.String }, { httpApiStatus: 404 }) {}

export class Conflict extends Schema.TaggedError<Conflict>()("Conflict", { message: Schema.String }, { httpApiStatus: 409 }) {}

/** An invitation link that cannot be used, and why (SPEC CPT-17). */
export class InvitationInvalid extends Schema.TaggedError<InvitationInvalid>()(
  "InvitationInvalid",
  { reason: Schema.Literals(["unknown", "expired", "revoked"]), message: Schema.String },
  { httpApiStatus: 410 },
) {}

/** A card that breaks the rules of SPEC ADM-22; the form shows each issue next to its field. */
export class CardInvalid extends Schema.TaggedError<CardInvalid>()(
  "CardInvalid",
  { message: Schema.String, issues: Schema.Array(Schema.Struct({ lang: Schema.Literals(["en", "fr", "es"]), code: Schema.String })) },
  { httpApiStatus: 422 },
) {}
