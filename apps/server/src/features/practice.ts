import { Conflict, Forbidden, InvitationInvalid, NotFound, type AcceptInvitation, type AuthUser, type Invitation, type InvitationPreview, type Me, type Member, type NewInvitation } from "@vet-rounds/api"
import { personKey } from "@vet-rounds/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { createHash, randomBytes } from "node:crypto"
import { Db } from "../db.ts"
import { Profiles } from "./me.ts"

/*
 * Invitations and members (SPEC CPT-11, CPT-16..18). The owner checks here give
 * clear errors; the row level security policies of the migration enforce the
 * same rules whatever this code does.
 */

/** The secret in a link. Only its hash reaches the database. */
const newToken = () => randomBytes(24).toString("base64url")
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex")
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const InvitationRow = Schema.Struct({ id: Schema.String, created_at: Schema.Number, expires_at: Schema.Number })
const MemberRow = Schema.Struct({ user_id: Schema.String, display_name: Schema.String, role: Schema.Literals(["owner", "member"]), joined_at: Schema.Number })
const PreviewRow = Schema.Struct({ practice_name: Schema.String, expires_at: Schema.Number, status: Schema.Literals(["valid", "expired", "revoked"]) })
const JoinRow = Schema.Struct({ status: Schema.Literals(["joined", "unknown", "revoked", "expired", "member", "name_taken"]) })

const invalid = {
  unknown: () => new InvitationInvalid({ reason: "unknown", message: "This invitation link is not valid." }),
  expired: () => new InvitationInvalid({ reason: "expired", message: "This invitation link has expired. Ask the practice for a new one." }),
  revoked: () => new InvitationInvalid({ reason: "revoked", message: "This invitation link was withdrawn. Ask the practice for a new one." }),
}

const toInvitation = (r: typeof InvitationRow.Type): Invitation => ({ id: r.id, createdAt: r.created_at, expiresAt: r.expires_at })

export class Practice extends Context.Service<
  Practice,
  {
    readonly invitations: (user: AuthUser) => Effect.Effect<ReadonlyArray<Invitation>, Forbidden>
    readonly invite: (user: AuthUser) => Effect.Effect<NewInvitation, Forbidden>
    readonly revoke: (user: AuthUser, id: string) => Effect.Effect<void, Forbidden | NotFound>
    readonly members: (user: AuthUser) => Effect.Effect<ReadonlyArray<Member>, Forbidden>
    readonly removeMember: (user: AuthUser, userId: string) => Effect.Effect<void, Forbidden | NotFound>
    /** Close the practice (deleted 30 days later) or take that back; owner only. */
    readonly close: (user: AuthUser) => Effect.Effect<Me, Forbidden>
    readonly reopen: (user: AuthUser) => Effect.Effect<Me, Forbidden>
    readonly preview: (token: string) => Effect.Effect<InvitationPreview, InvitationInvalid>
    readonly join: (user: AuthUser, input: AcceptInvitation) => Effect.Effect<Me, InvitationInvalid | Conflict>
  }
>()("vet-rounds/Practice") {
  static readonly layer = Layer.effect(
    Practice,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const db = yield* Db
      const profiles = yield* Profiles

      const requireOwner = (user: AuthUser) =>
        Effect.flatMap(profiles.me(user), (me) =>
          me.membership?.role === "owner" ? Effect.void : Effect.fail(new Forbidden({ message: "Only the practice owner can do this." })),
        )

      /** Run as the caller, decoding the rows; a database failure is a defect, not an answer. */
      const rows = <S extends Schema.Top>(userId: string | null, schema: S, query: Effect.Effect<ReadonlyArray<unknown>, unknown>) =>
        db.asUser(userId, query).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(schema))), Effect.orDie)

      const invitations = Effect.fn("Practice.invitations")(function* (user: AuthUser) {
        yield* requireOwner(user)
        const found = yield* rows(
          user.userId,
          InvitationRow,
          sql`select id::text, (extract(epoch from created_at) * 1000)::float8 as created_at, (extract(epoch from expires_at) * 1000)::float8 as expires_at
                from invitations where revoked_at is null and expires_at > now() order by created_at desc`,
        )
        return found.map(toInvitation)
      })

      const invite = Effect.fn("Practice.invite")(function* (user: AuthUser) {
        yield* requireOwner(user)
        const token = newToken()
        const [row] = yield* rows(
          user.userId,
          InvitationRow,
          sql`insert into invitations (practice_id, token_hash, created_by) values (app_practice_id(), ${hashOf(token)}, app_user_id())
              returning id::text, (extract(epoch from created_at) * 1000)::float8 as created_at, (extract(epoch from expires_at) * 1000)::float8 as expires_at`,
        )
        if (!row) return yield* Effect.die(new Error("invitation insert returned nothing"))
        return { ...toInvitation(row), token }
      })

      const revoke = Effect.fn("Practice.revoke")(function* (user: AuthUser, id: string) {
        yield* requireOwner(user)
        const done = UUID.test(id)
          ? yield* rows(user.userId, Schema.Struct({ id: Schema.String }), sql`update invitations set revoked_at = now() where id = ${id} and revoked_at is null returning id::text`)
          : []
        if (!done.length) return yield* new NotFound({ message: "No such invitation." })
      })

      const members = Effect.fn("Practice.members")(function* (user: AuthUser) {
        yield* requireOwner(user)
        const found = yield* rows(
          user.userId,
          MemberRow,
          sql`select user_id::text, display_name, role, (extract(epoch from created_at) * 1000)::float8 as joined_at
                from memberships order by role = 'owner' desc, created_at`,
        )
        return found.map((r) => ({ userId: r.user_id, displayName: r.display_name, role: r.role, joinedAt: r.joined_at }))
      })

      // The policy only lets an owner delete a member of their own practice: the owner themselves is out of reach.
      const removeMember = Effect.fn("Practice.removeMember")(function* (user: AuthUser, userId: string) {
        yield* requireOwner(user)
        const done = UUID.test(userId)
          ? yield* rows(user.userId, Schema.Struct({ user_id: Schema.String }), sql`delete from memberships where user_id = ${userId} returning user_id::text`)
          : []
        if (!done.length) return yield* new NotFound({ message: "No such member." })
      })

      const preview = Effect.fn("Practice.preview")(function* (token: string) {
        const [row] = yield* rows(
          null,
          PreviewRow,
          sql`select practice_name, (extract(epoch from expires_at) * 1000)::float8 as expires_at, status from invitation_preview(${hashOf(token)})`,
        )
        if (!row) return yield* invalid.unknown()
        if (row.status !== "valid") return yield* invalid[row.status]()
        return { practiceName: row.practice_name, expiresAt: row.expires_at }
      })

      const join = Effect.fn("Practice.join")(function* (user: AuthUser, input: AcceptInvitation) {
        const displayName = input.displayName.trim()
        const [row] = yield* rows(user.userId, JoinRow, sql`select accept_invitation(${hashOf(input.token)}, ${displayName}, ${personKey(displayName)}) as status`)
        switch (row?.status) {
          case "joined":
            return yield* profiles.me(user)
          case "member":
            return yield* new Conflict({ message: "You already belong to a practice." })
          case "name_taken":
            return yield* new Conflict({ message: "Someone in this practice already uses this name on their records. Add an initial or a surname." })
          case "expired":
          case "revoked":
            return yield* invalid[row.status]()
          default:
            return yield* invalid.unknown()
        }
      })

      const setClosing = (closing: boolean) =>
        Effect.fn(closing ? "Practice.close" : "Practice.reopen")(function* (user: AuthUser) {
          yield* requireOwner(user)
          yield* db.asUser(user.userId, closing ? sql`select close_practice()` : sql`select reopen_practice()`).pipe(Effect.orDie)
          return yield* profiles.me(user)
        })

      return Practice.of({ invitations, invite, revoke, members, removeMember, preview, join, close: setClosing(true), reopen: setClosing(false) })
    }),
  )
}
