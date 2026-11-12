import { assert, describe, layer } from "@effect/vitest"
import { Effect } from "effect"
import { SqlClient } from "effect/sql"
import { readFileSync } from "node:fs"
import { seedCards, seedImages } from "../src/seed.ts"
import type { CardDraft } from "@vet-rounds/domain"
import { clientAs, newUser, otherKey, record, ServerTest, session, token } from "./support.ts"

/*
 * The API against a real Postgres with the real migrations (row level security
 * included). `excludeTestServices`: token expiry is checked against the real clock.
 */

const bankFile = (file: string): unknown => JSON.parse(readFileSync(new URL(`../../../docs/spec/data/${file}`, import.meta.url), "utf8")).questions

/** A signed-in person with a practice of their own. */
const withPractice = (name: string, country = "FR") =>
  Effect.gen(function* () {
    const id = yield* newUser
    const api = yield* clientAs(token(id))
    yield* api.me.createPractice({ payload: { name: `${name}'s practice`, displayName: name, country } })
    return { id, api }
  })

const view = (api: Effect.Success<ReturnType<typeof clientAs>>, id: string) =>
  Effect.map(api.sync.push({ payload: { sessions: [] } }), (r) => r.sessions.find((s) => s.id === id))

layer(ServerTest, { timeout: 60_000, excludeTestServices: true })("API", (it) => {
  it.effect("answers the health check", () => Effect.flatMap(clientAs(null), (api) => api.health()))

  describe("authentication (TECH-SPEC §5.4)", () => {
    it.effect("refuses no token, a foreign signature, the wrong issuer and an expired token", () =>
      Effect.gen(function* () {
        const id = yield* newUser
        for (const bearer of [null, token(id, { key: otherKey }), token(id, { issuer: "https://evil.test/auth/v1" }), token(id, { expiresIn: -60 })]) {
          const api = yield* clientAs(bearer)
          const error = yield* Effect.flip(api.me.get())
          assert.strictEqual(error._tag, "Unauthorized")
        }
      }),
    )
  })

  describe("onboarding (SPEC CPT-04)", () => {
    it.effect("a new person has no practice; creating one makes them its owner, on the country's clock", () =>
      Effect.gen(function* () {
        const id = yield* newUser
        const api = yield* clientAs(token(id))
        assert.isNull((yield* api.me.get()).membership)
        const after = yield* api.me.createPractice({ payload: { name: "Clinique des Alpes", displayName: "Camille", country: "FR" } })
        assert.include(after.membership, { practiceName: "Clinique des Alpes", role: "owner", displayName: "Camille", timeZone: "Europe/Paris", country: "FR" })
      }),
    )

    it.effect("CPT-12 one practice per person", () =>
      Effect.gen(function* () {
        const { api } = yield* withPractice("Yann")
        const error = yield* Effect.flip(api.me.createPractice({ payload: { name: "Second", displayName: "Yann", country: "GB" } }))
        assert.strictEqual(error._tag, "Conflict")
      }),
    )
  })

  describe("the card bank (SPEC BAN-03, DEM-01)", () => {
    it.effect("serves the demo bank to anyone and the full bank only to a practice", () =>
      Effect.gen(function* () {
        yield* seedCards("full", bankFile("questions.json"))
        yield* seedCards("demo", bankFile("questions-demo.json"))

        const anyone = yield* clientAs(null)
        assert.strictEqual((yield* anyone.demo.bank({ query: {} })).cards?.length, 56)

        const stranger = yield* clientAs(token(yield* newUser))
        assert.strictEqual((yield* Effect.flip(stranger.bank.full({ query: {} })))._tag, "Forbidden")

        const { api } = yield* withPractice("Inès")
        assert.strictEqual((yield* api.bank.full({ query: {} })).cards?.length, 1429)
      }),
    )

    it.effect("hides retired cards", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        yield* sql`update cards set status = 'retired' where id = 'cardio-0001'`
        const { api } = yield* withPractice("Tom")
        const full = yield* api.bank.full({ query: {} })
        yield* sql`update cards set status = 'published' where id = 'cardio-0001'`
        assert.isFalse((full.cards ?? []).some((c) => c.id === "cardio-0001"))
      }),
    )

    it.effect("sends the bank again only when it changed", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const { api } = yield* withPractice("Noor")
        const first = yield* api.bank.full({ query: {} })
        const same = yield* api.bank.full({ query: { version: first.version } })
        assert.strictEqual(same.version, first.version)
        assert.isNull(same.cards)
        yield* sql`update cards set status = 'retired' where id = 'cardio-0002'`
        const changed = yield* api.bank.full({ query: { version: first.version } })
        yield* sql`update cards set status = 'published' where id = 'cardio-0002'`
        assert.notStrictEqual(changed.version, first.version)
        assert.isFalse((changed.cards ?? []).some((c) => c.id === "cardio-0002"))
        assert.strictEqual(changed.cards?.length, 1428)
      }),
    )
  })

  describe("CPD sync (SPEC §7, CPT-19..25)", () => {
    it.effect("TECH-SPEC §9 a sync with a cursor brings back only the sessions changed since", () =>
      Effect.gen(function* () {
        const { api } = yield* withPractice("Iris")
        const old = session(["Iris"])
        const first = yield* api.sync.push({ payload: { sessions: [old] } })
        assert.isTrue(first.sessions.some((x) => x.id === old.id))
        // Nothing changed since: an empty answer once the overlap has passed.
        const later = yield* api.sync.push({ payload: { sessions: [], since: first.cursor + 10 * 60_000 } })
        assert.deepStrictEqual(later.sessions, [])
        // A reflection edited elsewhere comes back, with every record of its session.
        const base = old.records[0]
        if (!base) throw new Error("fixture")
        const edited = { ...old, records: [{ ...base, reflection: "edited", reflectionEditedAt: Date.now() }] }
        const fresh = session(["Iris"])
        const next = yield* api.sync.push({ payload: { sessions: [edited, fresh], since: first.cursor } })
        assert.deepStrictEqual(next.sessions.map((x) => x.id).sort(), [old.id, fresh.id].sort())
        assert.strictEqual(next.sessions.find((x) => x.id === old.id)?.records[0]?.reflection, "edited")
        // Without a cursor, everything readable, as before.
        assert.strictEqual((yield* api.sync.push({ payload: { sessions: [] } })).sessions.length, 2)
      }),
    )

    it.effect("stores every block of a record and gives it back unchanged (fix for B1)", () =>
      Effect.gen(function* () {
        const { api } = yield* withPractice("Anne")
        const s = session(["Anne", "Paul"])
        yield* api.sync.push({ payload: { sessions: [s] } })
        assert.deepStrictEqual(yield* view(api, s.id), s)
      }),
    )

    it.effect("CPT-20 a practice never sees another's sessions and cannot write into them", () =>
      Effect.gen(function* () {
        const a = yield* withPractice("Alice")
        const b = yield* withPractice("Bruno")
        const s = session(["Alice"])
        yield* a.api.sync.push({ payload: { sessions: [s] } })
        assert.isUndefined(yield* view(b.api, s.id))

        // B reuses A's session id with a forged record: nothing reaches A.
        const forged = { ...s, records: [record(s.id, 1, "Bruno", { reflection: "forged", reflectionEditedAt: Date.now() })] }
        yield* b.api.sync.push({ payload: { sessions: [forged] } })
        assert.deepStrictEqual((yield* view(a.api, s.id))?.records.map((r) => r.name), ["Alice"])
      }),
    )

    it.effect("CPD-31 a record's figures never change; CPD-42 the newest reflection edit wins", () =>
      Effect.gen(function* () {
        const { api } = yield* withPractice("Chloé")
        const s = session(["Chloé"])
        const base = s.records[0]
        if (!base) throw new Error("fixture")
        const push = (r: typeof base) => api.sync.push({ payload: { sessions: [{ ...s, records: [r] }] } })
        yield* push(base)
        yield* push({ ...base, faced: 99, correct: 99, reflection: "newer", reflectionEditedAt: 2_000 })
        yield* push({ ...base, reflection: "older", reflectionEditedAt: 1_000 })
        const stored = (yield* view(api, s.id))?.records[0]
        assert.strictEqual(stored?.faced, 3)
        assert.strictEqual(stored?.reflection, "newer")
      }),
    )

    it.effect("CPT-19 a member reads only their own records; the owner reads them all", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const owner = yield* withPractice("Owen")
        const memberId = yield* newUser
        yield* sql`insert into memberships (user_id, practice_id, role, display_name, person_key)
                   select ${memberId}, practice_id, 'member', 'Mia', 'mia' from memberships where user_id = ${owner.id}`
        const member = yield* clientAs(token(memberId))
        const s = session(["Owen", "Mia", "Guest"])
        yield* owner.api.sync.push({ payload: { sessions: [s] } })
        assert.deepStrictEqual((yield* view(owner.api, s.id))?.records.map((r) => r.name), ["Owen", "Mia", "Guest"])
        assert.deepStrictEqual((yield* view(member, s.id))?.records.map((r) => r.name), ["Mia"])
      }),
    )

    it.effect("refuses a person without a practice", () =>
      Effect.gen(function* () {
        const stranger = yield* clientAs(token(yield* newUser))
        const error = yield* Effect.flip(stranger.sync.push({ payload: { sessions: [session(["X"])] } }))
        assert.strictEqual(error._tag, "Forbidden")
      }),
    )
  })

  describe("invitations and members (SPEC CPT-11, CPT-16..18)", () => {
    /** The owner makes a link; returns its token. */
    const link = (owner: { api: Effect.Success<ReturnType<typeof clientAs>> }) => Effect.map(owner.api.practice.invite(), (i) => i.token)

    it.effect("CPT-11, CPT-16 a link names the practice before sign-in, and makes whoever opens it a member", () =>
      Effect.gen(function* () {
        const owner = yield* withPractice("Owen")
        const invitation = yield* owner.api.practice.invite()
        assert.isTrue(invitation.expiresAt - invitation.createdAt > 6.9 * 24 * 3600_000)
        assert.deepStrictEqual((yield* owner.api.practice.invitations()).map((i) => i.id), [invitation.id])

        const anonymous = yield* clientAs(null)
        assert.strictEqual((yield* anonymous.invitation.preview({ params: { token: invitation.token } })).practiceName, "Owen's practice")

        const newcomer = yield* clientAs(token(yield* newUser))
        const me = yield* newcomer.practice.join({ payload: { token: invitation.token, displayName: " Mia " } })
        assert.deepStrictEqual([me.membership?.practiceName, me.membership?.role, me.membership?.displayName], ["Owen's practice", "member", "Mia"])
        assert.deepStrictEqual((yield* owner.api.practice.members()).map((m) => [m.displayName, m.role]), [["Owen", "owner"], ["Mia", "member"]])
        // A member has the full bank but none of the owner's tools (CPT-19).
        yield* newcomer.bank.full({ query: {} })
        assert.strictEqual((yield* Effect.flip(newcomer.practice.invite()))._tag, "Forbidden")
        assert.strictEqual((yield* Effect.flip(newcomer.practice.members()))._tag, "Forbidden")
      }),
    )

    it.effect("CPT-17 a revoked, expired or unknown link says why and changes nothing", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const owner = yield* withPractice("Owen")
        const anonymous = yield* clientAs(null)
        const newcomer = yield* clientAs(token(yield* newUser))
        const reasonOf = (t: string) => Effect.map(Effect.flip(anonymous.invitation.preview({ params: { token: t } })), (e) => (e._tag === "InvitationInvalid" ? e.reason : e._tag))
        const joinReason = (t: string) => Effect.map(Effect.flip(newcomer.practice.join({ payload: { token: t, displayName: "Mia" } })), (e) => (e._tag === "InvitationInvalid" ? e.reason : e._tag))

        const revoked = yield* owner.api.practice.invite()
        yield* owner.api.practice.revoke({ params: { id: revoked.id } })
        assert.strictEqual(yield* reasonOf(revoked.token), "revoked")
        assert.strictEqual(yield* joinReason(revoked.token), "revoked")
        assert.deepStrictEqual(yield* owner.api.practice.invitations(), [])

        const expired = yield* owner.api.practice.invite()
        yield* sql`update invitations set expires_at = now() - interval '1 minute' where id = ${expired.id}`
        assert.strictEqual(yield* reasonOf(expired.token), "expired")
        assert.strictEqual(yield* joinReason(expired.token), "expired")

        assert.strictEqual(yield* reasonOf("no-such-link"), "unknown")
        assert.strictEqual(yield* joinReason("no-such-link"), "unknown")
        assert.isNull((yield* newcomer.me.get()).membership)
      }),
    )

    it.effect("CPT-17 someone already in a practice, or a name already on the practice's records, is refused", () =>
      Effect.gen(function* () {
        const owner = yield* withPractice("Owen")
        const other = yield* withPractice("Olga")
        const t = yield* link(owner)
        assert.strictEqual((yield* Effect.flip(other.api.practice.join({ payload: { token: t, displayName: "Olga" } })))._tag, "Conflict")
        assert.strictEqual((yield* other.api.me.get()).membership?.practiceName, "Olga's practice")

        const namesake = yield* clientAs(token(yield* newUser))
        assert.strictEqual((yield* Effect.flip(namesake.practice.join({ payload: { token: t, displayName: "owen" } })))._tag, "Conflict")
        assert.isNull((yield* namesake.me.get()).membership)
      }),
    )

    it.effect("CPT-18 the owner removes a member, whose records stay with the practice; nobody reaches another practice", () =>
      Effect.gen(function* () {
        const owner = yield* withPractice("Owen")
        const memberId = yield* newUser
        const member = yield* clientAs(token(memberId))
        yield* member.practice.join({ payload: { token: yield* link(owner), displayName: "Mia" } })
        const s = session(["Owen", "Mia"])
        yield* member.sync.push({ payload: { sessions: [s] } })

        // The owner cannot remove themselves; a stranger's owner cannot touch this practice.
        assert.strictEqual((yield* Effect.flip(owner.api.practice.removeMember({ params: { userId: owner.id } })))._tag, "NotFound")
        const stranger = yield* withPractice("Sven")
        assert.strictEqual((yield* Effect.flip(stranger.api.practice.removeMember({ params: { userId: memberId } })))._tag, "NotFound")
        const invitation = yield* owner.api.practice.invite()
        assert.strictEqual((yield* Effect.flip(stranger.api.practice.revoke({ params: { id: invitation.id } })))._tag, "NotFound")
        assert.deepStrictEqual(yield* stranger.api.practice.invitations(), [])

        yield* owner.api.practice.removeMember({ params: { userId: memberId } })
        assert.isNull((yield* member.me.get()).membership)
        assert.deepStrictEqual((yield* view(owner.api, s.id))?.records.map((r) => r.name), ["Owen", "Mia"])
      }),
    )
  })

  describe("data rights (docs/spec/RGPD.md §4, §5)", () => {
    const link = (owner: { api: Effect.Success<ReturnType<typeof clientAs>> }) => Effect.map(owner.api.practice.invite(), (i) => i.token)

    it.effect("a member deletes their account: the identity goes, the records stay with the practice", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const owner = yield* withPractice("Nora")
        const memberId = yield* newUser
        const member = yield* clientAs(token(memberId))
        yield* member.practice.join({ payload: { token: yield* link(owner), displayName: "Lea" } })
        const s = session(["Nora", "Lea"])
        yield* member.sync.push({ payload: { sessions: [s] } })

        assert.deepStrictEqual(yield* member.me.deleteAccount(), { status: "deleted" })
        assert.strictEqual((yield* sql<{ n: number }>`select count(*)::int as n from auth.users where id = ${memberId}`)[0]?.n, 0)
        assert.deepStrictEqual((yield* owner.api.practice.members()).map((m) => m.displayName), ["Nora"])
        assert.deepStrictEqual((yield* view(owner.api, s.id))?.records.map((r) => r.name), ["Nora", "Lea"])
      }),
    )

    it.effect("an owner closes the practice first; reopening keeps it; once due, the purge deletes it all", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const owner = yield* withPractice("Omar")
        const s = session(["Omar"])
        yield* owner.api.sync.push({ payload: { sessions: [s] } })
        assert.deepStrictEqual(yield* owner.api.me.deleteAccount(), { status: "close_practice_first" })

        const closing = yield* owner.api.practice.close()
        const due = closing.membership?.closingAt ?? 0
        assert.isAbove(due, Date.now() + 29 * 86_400_000)
        assert.isNull((yield* owner.api.practice.reopen()).membership?.closingAt)

        // A member cannot close the practice.
        const memberId = yield* newUser
        const member = yield* clientAs(token(memberId))
        yield* member.practice.join({ payload: { token: yield* link(owner), displayName: "Ana" } })
        assert.strictEqual((yield* Effect.flip(member.practice.close()))._tag, "Forbidden")

        yield* owner.api.practice.close()
        assert.deepStrictEqual(yield* owner.api.me.deleteAccount(), { status: "deleted" })
        const practiceId = closing.membership?.practiceId ?? ""
        yield* sql`update practices set deletion_due_at = now() - interval '1 minute' where id = ${practiceId}`
        yield* sql`select purge_expired()`
        assert.strictEqual((yield* sql<{ n: number }>`select count(*)::int as n from game_sessions where practice_id = ${practiceId}`)[0]?.n, 0)
        assert.isNull((yield* member.me.get()).membership)
      }),
    )
  })

  describe("the admin space: cards (SPEC §6.4)", () => {
    const draft = (prompt: string, over: Partial<CardDraft> = {}): CardDraft => ({
      bank: "full",
      category: "endo",
      difficulty: "orange",
      type: "open",
      image: null,
      locales: {
        en: { type: "open", prompt, sourceText: "", answer: "Low-dose dexamethasone suppression test.", explanation: null, accept: null, choices: null, correctIndex: null },
        fr: { type: "open", prompt: `FR ${prompt}`, sourceText: "", answer: "Test de freinage à la dexaméthasone à faible dose.", explanation: null, accept: null, choices: null, correctIndex: null },
        es: null,
      },
      translationStatus: { fr: "reviewed", es: "missing" },
      flags: [],
      ...over,
    })

    /** A signed-in administrator. */
    const asAdmin = Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const id = yield* newUser
      yield* sql`insert into admins (user_id) values (${id})`
      return yield* clientAs(token(id, { email: "max@vet-rounds.test" }))
    })

    it.effect("ADM-01 nobody else reaches the admin space, and the database refuses their writes too", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const owner = yield* withPractice("Owen")
        assert.strictEqual((yield* Effect.flip(owner.api.admin.cards()))._tag, "Forbidden")
        assert.strictEqual((yield* Effect.flip(owner.api.admin.createCard({ payload: { draft: draft("Which test?"), status: "published" } })))._tag, "Forbidden")
        const direct = yield* Effect.flip(
          sql.withTransaction(
            Effect.gen(function* () {
              yield* sql`select set_config('app.user_id', ${owner.id}, true)`
              yield* sql`set local role vet_app`
              yield* sql`insert into cards (id, bank, content) values ('endo-9999', 'full', '{}'::jsonb)`
            }),
          ),
        )
        assert.strictEqual(direct._tag, "SqlError")
      }),
    )

    it.effect("ADM-20 card pictures: seeded, served to anyone, written only by an administrator, and only as PNG", () =>
      Effect.gen(function* () {
        const png = (...tail: Array<number>) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...tail])
        yield* seedImages([{ name: "data/images/cardio-0004.png", bytes: png(1, 2, 3) }])
        const anyone = yield* clientAs(null)
        assert.deepStrictEqual([...(yield* anyone.images.get({ params: { name: "cardio-0004.png" } }))], [...png(1, 2, 3)])
        assert.strictEqual((yield* Effect.flip(anyone.images.get({ params: { name: "nothing-here.png" } })))._tag, "NotFound")

        const owner = yield* withPractice("Pia")
        assert.strictEqual((yield* Effect.flip(owner.api.admin.putImage({ params: { name: "endo-0001-x.png" }, payload: png(4) })))._tag, "Forbidden")

        const admin = yield* asAdmin
        assert.deepStrictEqual(yield* admin.admin.putImage({ params: { name: "endo-0001-x.png" }, payload: png(4) }), { name: "endo-0001-x.png" })
        assert.deepStrictEqual([...(yield* anyone.images.get({ params: { name: "endo-0001-x.png" } }))], [...png(4)])
        assert.strictEqual((yield* Effect.flip(admin.admin.putImage({ params: { name: "endo-0001-y.png" }, payload: new Uint8Array([1, 2, 3]) })))._tag, "CardInvalid")
      }),
    )

    it.effect("ADM-25, ADM-28 a new card gets the next id, a draft is never dealt, publishing deals it, retiring stops it", () =>
      Effect.gen(function* () {
        const admin = yield* asAdmin
        const player = yield* withPractice("Petra")
        const first = yield* admin.admin.createCard({ payload: { draft: draft("Which test confirms hyperadrenocorticism?"), status: "draft" } })
        const second = yield* admin.admin.createCard({ payload: { draft: draft("Which breed is predisposed?"), status: "draft" } })
        const n = (id: string) => Number(id.split("-")[1])
        assert.match(first.card.id, /^endo-\d{4}$/)
        assert.strictEqual(n(second.card.id), n(first.card.id) + 1)
        assert.strictEqual(first.card.points, 3)
        assert.strictEqual(first.updatedBy, "max@vet-rounds.test")

        const dealt = () => Effect.map(player.api.bank.full({ query: {} }), (b) => (b.cards ?? []).some((c) => c.id === first.card.id))
        assert.isFalse(yield* dealt())
        const published = yield* admin.admin.setStatus({ params: { id: first.card.id }, payload: { status: "published", version: first.version } })
        assert.isTrue(yield* dealt())
        yield* admin.admin.setStatus({ params: { id: first.card.id }, payload: { status: "retired", version: published.version } })
        assert.isFalse(yield* dealt())
        // Retired, not deleted: still listed for administrators.
        assert.strictEqual((yield* admin.admin.cards()).find((c) => c.card.id === first.card.id)?.status, "retired")
      }),
    )

    it.effect("ADM-22 an invalid card is refused with every issue named", () =>
      Effect.gen(function* () {
        const admin = yield* asAdmin
        const bad = draft("", { type: "mcq" })
        const error = yield* Effect.flip(admin.admin.createCard({ payload: { draft: bad, status: "draft" } }))
        assert.strictEqual(error._tag, "CardInvalid")
        if (error._tag === "CardInvalid") assert.includeMembers(error.issues.map((i) => `${i.lang}:${i.code}`), ["en:promptRequired", "en:choicesCount", "en:correctRequired"])
      }),
    )

    it.effect("ADM-27, BAN-11 an edit keeps the old version, stales an untouched translation, and can be reverted", () =>
      Effect.gen(function* () {
        const admin = yield* asAdmin
        const created = yield* admin.admin.createCard({ payload: { draft: draft("Which test confirms it?"), status: "published" } })
        const id = created.card.id
        const edited = draft("Which test confirms it?")
        const changed = { ...edited, locales: { ...edited.locales, en: { ...edited.locales.en, answer: "ACTH stimulation test." } } }
        const saved = yield* admin.admin.updateCard({ params: { id }, payload: { draft: changed, status: "published", version: created.version } })
        assert.strictEqual(saved.version, created.version + 1)
        assert.strictEqual(saved.card.translationStatus.fr, "stale")

        // Two admins on one card: the second save, based on the old version, is refused.
        assert.strictEqual((yield* Effect.flip(admin.admin.updateCard({ params: { id }, payload: { draft: changed, status: "published", version: created.version } })))._tag, "Conflict")

        const history = yield* admin.admin.history({ params: { id } })
        assert.deepStrictEqual(history.map((v) => v.version), [created.version])
        assert.strictEqual(history[0]?.card.locales.en.answer, "Low-dose dexamethasone suppression test.")
        assert.strictEqual(history[0]?.editedBy, "max@vet-rounds.test")

        const reverted = yield* admin.admin.revert({ params: { id }, payload: { to: created.version, version: saved.version } })
        assert.strictEqual(reverted.version, saved.version + 1)
        assert.strictEqual(reverted.card.locales.en.answer, "Low-dose dexamethasone suppression test.")
        assert.strictEqual(reverted.card.translationStatus.fr, "reviewed")
        assert.deepStrictEqual((yield* admin.admin.history({ params: { id } })).map((v) => v.version), [saved.version, created.version])
      }),
    )
  })

  describe("reports on cards (SPEC ADM-50..54)", () => {
    const uuid = () => crypto.randomUUID()

    it.effect("ADM-50, ADM-52 a player reports a card; who and from where come from the session; a resend is stored once", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const adminId = yield* newUser
        yield* sql`insert into admins (user_id) values (${adminId})`
        const admin = yield* clientAs(token(adminId, { email: "max@vet-rounds.test" }))
        const card = yield* admin.admin.createCard({
          payload: {
            status: "published",
            draft: {
              bank: "full", category: "neuro", difficulty: "green", type: "open", image: null,
              locales: { en: { type: "open", prompt: "Which nerve?", sourceText: "", answer: "The facial nerve.", explanation: null, accept: null, choices: null, correctIndex: null }, fr: null, es: null },
              translationStatus: { fr: "missing", es: "missing" }, flags: [],
            },
          },
        })
        const player = yield* withPractice("Petra")
        const report = { id: uuid(), cardId: card.card.id, lang: "fr" as const, reason: "translation" as const, comment: "  « nerf facial » manque  ", at: Date.now() - 3_600_000 }
        const unknownCard = { ...report, id: uuid(), cardId: "neuro-9999" }
        assert.strictEqual((yield* player.api.reports.send({ payload: { reports: [report, unknownCard] } })).stored, 1)
        assert.strictEqual((yield* player.api.reports.send({ payload: { reports: [report] } })).stored, 0)

        const inbox = (yield* admin.admin.reports()).filter((r) => r.cardId === card.card.id)
        assert.strictEqual(inbox.length, 1)
        const [r] = inbox
        assert.deepStrictEqual([r?.reporterName, r?.practiceName, r?.cardVersion, r?.status, r?.comment], ["Petra", "Petra's practice", card.version, "new", "« nerf facial » manque"])
        assert.isTrue(Math.abs((r?.createdAt ?? 0) - report.at) < 1000)

        // ADM-01: the inbox is for administrators only.
        assert.strictEqual((yield* Effect.flip(player.api.admin.reports()))._tag, "Forbidden")
      }),
    )

    it.effect("ADM-54 a report moves through its statuses, keeping who handled it", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const adminId = yield* newUser
        yield* sql`insert into admins (user_id) values (${adminId})`
        const admin = yield* clientAs(token(adminId, { email: "zax@vet-rounds.test" }))
        const [anyCard] = yield* sql<{ id: string }>`select id from cards limit 1`
        const player = yield* withPractice("Paul")
        const id = uuid()
        yield* player.api.reports.send({ payload: { reports: [{ id, cardId: anyCard?.id ?? "", lang: "en", reason: "clinical", comment: null, at: Date.now() }] } })

        const taken = yield* admin.admin.setReportStatus({ params: { id }, payload: { status: "in_progress" } })
        assert.deepStrictEqual([taken.status, taken.handledBy], ["in_progress", "zax@vet-rounds.test"])
        assert.isNotNull(taken.handledAt)
        const reopened = yield* admin.admin.setReportStatus({ params: { id }, payload: { status: "new" } })
        assert.deepStrictEqual([reopened.status, reopened.handledBy, reopened.handledAt], ["new", null, null])
        assert.strictEqual((yield* Effect.flip(admin.admin.setReportStatus({ params: { id: uuid() }, payload: { status: "resolved" } })))._tag, "NotFound")
      }),
    )
  })

  describe("calibration counters (SPEC ADM-15..19)", () => {
    const tally = (cardId: string, over: Partial<Record<"draws" | "escapes" | "answers" | "correct" | "steals" | "stealsCorrect", number>> = {}) => ({
      cardId, draws: 1, escapes: 0, answers: 1, correct: 1, steals: 0, stealsCorrect: 0, ...over,
    })
    const openDraft = (answer: string, difficulty: "green" | "red" = "green") => ({
      bank: "full" as const, category: "git" as const, difficulty, type: "open" as const, image: null,
      locales: { en: { type: "open" as const, prompt: "Which enzyme?", sourceText: "", answer, explanation: null, accept: null, choices: null, correctIndex: null }, fr: null, es: null },
      translationStatus: { fr: "missing" as const, es: "missing" as const }, flags: [],
    })
    const setup = Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const adminId = yield* newUser
      yield* sql`insert into admins (user_id) values (${adminId})`
      const admin = yield* clientAs(token(adminId))
      const card = yield* admin.admin.createCard({ payload: { draft: openDraft("Trypsin."), status: "published" } })
      const demo = yield* admin.admin.createCard({ payload: { draft: { ...openDraft("Lipase."), bank: "demo" }, status: "published" } })
      return { admin, card, demo }
    })
    const statsOf = (admin: Effect.Success<ReturnType<typeof clientAs>>, id: string) => Effect.map(admin.admin.stats(), (all) => all.filter((x) => x.cardId === id))

    it.effect("ADM-15, ADM-16 games add to per-card totals; a resent batch, an admin's game and the demo count for nothing", () =>
      Effect.gen(function* () {
        const { admin, card, demo } = yield* setup
        const player = yield* withPractice("Petra")
        const batch = { batchId: crypto.randomUUID(), cards: [tally(card.card.id, { answers: 2, correct: 1, steals: 1, stealsCorrect: 1 }), tally(demo.card.id)] }
        assert.strictEqual((yield* player.api.stats.send({ payload: batch })).counted, 1)
        assert.strictEqual((yield* player.api.stats.send({ payload: batch })).counted, 0)
        assert.strictEqual((yield* admin.stats.send({ payload: { batchId: crypto.randomUUID(), cards: [tally(card.card.id)] } })).counted, 0)
        yield* player.api.stats.send({ payload: { batchId: crypto.randomUUID(), cards: [tally(card.card.id, { escapes: 1, answers: 0, correct: 0 })] } })

        assert.deepStrictEqual(yield* statsOf(admin, card.card.id), [
          { cardId: card.card.id, statsVersion: card.statsVersion, draws: 2, escapes: 1, answers: 2, correct: 1, steals: 1, stealsCorrect: 1 },
        ])
        assert.deepStrictEqual(yield* statsOf(admin, demo.card.id), [])
        assert.strictEqual((yield* Effect.flip(player.api.admin.stats()))._tag, "Forbidden")
      }),
    )

    it.effect("a forged batch cannot claim more right answers than answers, nor swamp a card", () =>
      Effect.gen(function* () {
        const { admin, card } = yield* setup
        const player = yield* withPractice("Mallory")
        yield* player.api.stats.send({ payload: { batchId: crypto.randomUUID(), cards: [tally(card.card.id, { draws: 10_000, answers: 3, correct: 99 })] } })
        const [row] = yield* statsOf(admin, card.card.id)
        assert.deepStrictEqual([row?.draws, row?.answers, row?.correct], [50, 3, 3])
      }),
    )

    it.effect("ADM-27 a new English wording starts the count again; a new colour does not; the old totals stay", () =>
      Effect.gen(function* () {
        const { admin, card } = yield* setup
        const player = yield* withPractice("Paul")
        const send = () => player.api.stats.send({ payload: { batchId: crypto.randomUUID(), cards: [tally(card.card.id)] } })
        yield* send()
        const recoloured = yield* admin.admin.updateCard({ params: { id: card.card.id }, payload: { draft: openDraft("Trypsin.", "red"), status: "published", version: card.version } })
        assert.strictEqual(recoloured.statsVersion, card.statsVersion)
        const reworded = yield* admin.admin.updateCard({ params: { id: card.card.id }, payload: { draft: openDraft("Trypsin, from the pancreas.", "red"), status: "published", version: recoloured.version } })
        assert.strictEqual(reworded.statsVersion, card.statsVersion + 1)
        yield* send()
        assert.deepStrictEqual((yield* statsOf(admin, card.card.id)).map((x) => [x.statsVersion, x.answers]), [[card.statsVersion, 1], [card.statsVersion + 1, 1]])
      }),
    )
  })
})
