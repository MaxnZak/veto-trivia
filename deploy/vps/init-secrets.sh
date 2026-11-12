#!/usr/bin/env bash
# Creates /etc/vetotrivia (root only) with every production secret, once. Never prints a value.
# Running it again keeps what is there: new keys would sign everyone out, new passwords
# would no longer match the database.
#   db.env    Postgres passwords (supabase_admin/postgres, supabase_auth_admin)
#   auth.env  Supabase Auth: database URL, JWT secret, ES256 signing key, Google client (filled separately)
#   api.env   API database URL
#   web.env   build arguments for the web app (public: auth origin and anon key)
set -euo pipefail
dir=/etc/vetotrivia
install -d -m 0700 -o root -g root "$dir"
umask 077
if [[ -f $dir/db.env ]]; then
  echo "secrets already in $dir: kept"
  exit 0
fi
NODE=/opt/nodejs/current/bin/node
"$NODE" --input-type=module - "$dir" <<'JS'
import { webcrypto as crypto, randomBytes, createHmac, randomUUID } from "node:crypto"
import { writeFileSync } from "node:fs"
const dir = process.argv[2]
const hex = (n) => randomBytes(n).toString("hex")
const pg = hex(24), authPg = hex(24), jwtSecret = hex(32)
const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])
const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.privateKey)), kid: randomUUID(), alg: "ES256", use: "sig", key_ops: ["sign", "verify"] }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url")
const now = Math.floor(Date.now() / 1000)
const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ iss: "supabase", role: "anon", iat: now, exp: now + 10 * 365 * 86400 })}`
const anon = `${body}.${createHmac("sha256", jwtSecret).update(body).digest("base64url")}`
const w = (f, s) => writeFileSync(`${dir}/${f}`, s, { mode: 0o600 })
w("db.env", `POSTGRES_PASSWORD=${pg}\nPGPASSWORD=${pg}\nAUTH_DB_PASSWORD=${authPg}\nJWT_SECRET=${jwtSecret}\nJWT_EXP=3600\n`)
w("auth.env", `GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:${authPg}@127.0.0.1:5432/postgres\nGOTRUE_JWT_SECRET=${jwtSecret}\nGOTRUE_JWT_KEYS=${JSON.stringify([jwk])}\nGOTRUE_EXTERNAL_GOOGLE_CLIENT_ID=\nGOTRUE_EXTERNAL_GOOGLE_SECRET=\n`)
w("api.env", `DATABASE_URL=postgres://postgres:${pg}@127.0.0.1:5432/postgres\n`)
w("web.env", `VITE_SUPABASE_URL=https://vetotrivia.lol\nVITE_SUPABASE_PUBLISHABLE_KEY=${anon}\n`)
JS
chmod 0600 "$dir"/*.env
echo "secrets written to $dir"
