import { PgClient } from "@effect/sql-pg"
import { Api, Authentication } from "@vet-rounds/api"
import type { CpdRecord, CpdSession } from "@vet-rounds/domain"
import { Effect, Layer, Redacted } from "effect"
import { HttpClientRequest, HttpServer } from "effect/http"
import { HttpApiMiddleware, HttpApiTest } from "effect/http-api"
import { Jwks } from "effect/jose"
import { SqlClient } from "effect/sql"
import { createSign, generateKeyPairSync, randomUUID } from "node:crypto"
import { AuthenticationLive, CryptoLive } from "../src/auth.ts"
import { Db } from "../src/db.ts"
import { HandlersLive } from "../src/http.ts"

export const SUPABASE_URL = "http://supabase.test"
process.env["SUPABASE_URL"] = SUPABASE_URL

/* ---- tokens: an ES256 key pair standing in for the Supabase project's signing key ---- */
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" })
const KID = "test-key"
const jwk = { ...publicKey.export({ format: "jwk" }), kid: KID, alg: "ES256", use: "sig" }

const b64 = (v: object | Buffer) => (Buffer.isBuffer(v) ? v : Buffer.from(JSON.stringify(v))).toString("base64url")

export const token = (userId: string, options: { email?: string; issuer?: string; expiresIn?: number; key?: typeof privateKey } = {}): string => {
  const now = Math.floor(Date.now() / 1000)
  const head = b64({ alg: "ES256", typ: "JWT", kid: KID })
  const body = b64({
    sub: userId,
    email: options.email ?? `${userId.slice(0, 8)}@practice.test`,
    aud: "authenticated",
    role: "authenticated",
    iss: options.issuer ?? `${SUPABASE_URL}/auth/v1`,
    iat: now,
    exp: now + (options.expiresIn ?? 3600),
  })
  const signer = createSign("SHA256")
  signer.update(`${head}.${body}`)
  return `${head}.${body}.${b64(signer.sign({ key: options.key ?? privateKey, dsaEncoding: "ieee-p1363" }))}`
}

export const otherKey = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey

/* ---- the server, wired to the test database ---- */
export const DATABASE_URL = "postgres://postgres:postgres@127.0.0.1:54329/vet_rounds_test"

export const PgTest = PgClient.layer({ url: Redacted.make(DATABASE_URL), maxConnections: 4 })

export const ServerTest = HandlersLive.pipe(
  Layer.provideMerge(AuthenticationLive),
  Layer.provide([Jwks.layerLocal({ keys: [jwk as never] }), CryptoLive]),
  Layer.provide(Db.layer),
  Layer.provideMerge(PgTest),
  Layer.provideMerge(HttpServer.layerServices),
)

const makeClient = HttpApiTest.groups(Api, ["system", "me", "practice", "invitation", "admin", "reports", "stats", "bank", "demo", "images", "sync"])

/** Send requests as this person (or with this raw bearer token). */
export const as = (bearer: string | null) =>
  HttpApiMiddleware.layerClient(Authentication, ({ next, request }) => next(bearer === null ? request : HttpClientRequest.bearerToken(request, bearer)))

/** A person known to Supabase Auth. */
export const newUser = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const id = randomUUID()
  yield* sql`insert into auth.users (id, email) values (${id}, ${`${id.slice(0, 8)}@practice.test`})`
  return id
})

/* ---- CPD fixtures ---- */
let seq = 0
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
export const sessionId = () => {
  seq++
  let tail = ""
  for (let i = 0, n = seq + Math.floor(Math.random() * 1e6); i < 6; i++, n = Math.floor(n / 32)) tail += ALPHABET[n % 32]
  return `VT-20261109-${tail}`
}

export const record = (session: string, seat: number, name: string, overrides: Partial<CpdRecord> = {}): CpdRecord => ({
  recordId: `${session}-0${seat + 1}`,
  seat,
  name,
  key: name.toLowerCase(),
  confirmedAt: null,
  faced: 3,
  correct: 2,
  points: 3,
  byDiscipline: [{ discipline: "cardio", faced: 3, correct: 2, points: 3 }],
  byBand: [{ difficulty: "yellow", faced: 3, correct: 2 }],
  grid: [{ discipline: "cardio", difficulty: "yellow", faced: 3, correct: 2 }],
  outcomes: [{ discipline: "cardio", difficulty: "yellow" }],
  misses: [{ cardId: "cardio-0110", question: "Which gene?", answer: "MyBPC3.", topic: "gene", discipline: "cardio", difficulty: "orange", role: "turn" }],
  reflection: "draft",
  reflectionEditedAt: null,
  ...overrides,
})

export const session = (names: ReadonlyArray<string>, id = sessionId()): CpdSession => ({
  id,
  startedAt: Date.UTC(2026, 10, 9, 18, 2),
  endedAt: Date.UTC(2026, 10, 9, 19, 34),
  durationMs: 92 * 60_000,
  minutes: 92,
  hours: 1.5,
  issuedAt: Date.UTC(2026, 10, 9, 19, 35),
  updatedAt: Date.UTC(2026, 10, 9, 19, 35),
  lang: "en",
  challenge: { id: "ch-std-2", name: "The Critical Care Resident" },
  questions: 9,
  players: names.length,
  winner: null,
  records: names.map((n, i) => record(id, i, n)),
})

/** A typed client that sends every request as this person (or with this raw bearer, or none). */
export const clientAs = (bearer: string | null) => makeClient.pipe(Effect.provide(as(bearer)))
