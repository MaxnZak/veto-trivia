// Development only: sign in to the LOCAL app without Google. Creates (or reuses) a local test
// account and prints a link that opens the app signed in as it, for 12 hours.
//   pnpm dev:login                     → max-test@example.test
//   pnpm dev:login someone@example.test
// The account then creates a practice like anyone (or joins one by invitation). To make it an
// administrator: pnpm --filter @vet-rounds/server admin:grant <email>
// Needs the local stack running (pnpm setup:local). Never works against a real project: the
// token is signed with the local key in supabase/signing_keys.json.
import { execFileSync } from "node:child_process"
import { createHash, createPrivateKey, randomUUID, sign } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"

// The Supabase CLI of this repo (a dev dependency), wherever the script is started from.
const SUPABASE = existsSync("node_modules/.bin/supabase") ? "node_modules/.bin/supabase" : "supabase"
const email = process.argv[2] ?? "max-test@example.test"
const env = Object.fromEntries(
  execFileSync(SUPABASE, ["status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    .split("\n")
    .map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
)
const api = env.API_URL
const admin = env.SECRET_KEY || env.SERVICE_ROLE_KEY
if (!api || !admin) throw new Error("The local Supabase stack is not running: run pnpm setup:local first.")
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(api)) throw new Error(`Refusing: ${api} is not a local stack.`)

// The account, through the local auth server's admin API (it exists already after the first run).
const headers = { apikey: admin, Authorization: `Bearer ${admin}`, "Content-Type": "application/json" }
// The account's id comes from its email, so a second run finds the same account without a lookup.
const hex = createHash("sha256").update(`vet-rounds-dev:${email}`).digest("hex")
const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
const res = await fetch(`${api}/auth/v1/admin/users`, { method: "POST", headers, body: JSON.stringify({ id, email, email_confirm: true, app_metadata: { provider: "google" } }) })
const created = res.ok ? await res.json() : null
const user = created ?? (await (await fetch(`${api}/auth/v1/admin/users/${id}`, { headers })).json())
if (!user?.id) throw new Error(`Could not create or find ${email} (${res.status}).`)

// A token signed like the local auth server signs them (ES256, its key, its issuer).
const [jwk] = JSON.parse(readFileSync("supabase/signing_keys.json", "utf8"))
// Node refuses a JWK that also lists its uses: keep only the key material.
const key = createPrivateKey({ key: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }, format: "jwk" })
const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url")
const now = Math.floor(Date.now() / 1000)
const exp = now + 12 * 3600
const body = `${b64({ alg: "ES256", kid: jwk.kid, typ: "JWT" })}.${b64({ iss: `${api}/auth/v1`, sub: user.id, aud: "authenticated", role: "authenticated", email, aal: "aal1", session_id: randomUUID(), iat: now, exp, app_metadata: { provider: "google" }, user_metadata: {} })}`
const token = `${body}.${sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`

const session = { access_token: token, refresh_token: "local-dev", token_type: "bearer", expires_in: exp - now, expires_at: exp, user: { id: user.id, aud: "authenticated", role: "authenticated", email, app_metadata: { provider: "google" }, user_metadata: {}, created_at: user.created_at } }
const web = process.env.WEB_URL ?? "http://localhost:5173"
console.log(`Signed in as ${email} until ${new Date(exp * 1000).toLocaleString()}. Open this link in the browser:\n\n${web}/dev-login#session=${b64(session)}\n`)
